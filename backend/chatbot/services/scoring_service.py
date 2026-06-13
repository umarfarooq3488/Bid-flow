import json
import logging
import re
from datetime import UTC, datetime
from pathlib import Path
from statistics import median
from typing import Any, Optional

from langchain_core.messages import HumanMessage, SystemMessage

from chatbot.models.api_models import ComplianceResult, ExtractionResult, WinFactors, WinScore
from chatbot.services.compliance_service import get_compliance_service
from chatbot.services.llm_service import get_llm_service
from chatbot.services.vector_service import get_vector_service

logger = logging.getLogger(__name__)

REASONING_PROMPT = """
You are a senior bid strategist. Given this win score data, write exactly one
concise paragraph (3â€“5 sentences) explaining the GO/NO-GO recommendation to a
bid manager. Be specific about the two strongest and two weakest factors.
Do not use bullet points. Do not repeat the numbers verbatim â€” interpret them.

Score data: {score_json}
"""


class ScoringService:
    def __init__(self) -> None:
        self.history = self._load_history()

    async def score(self, tender_id: str, capability_namespace: str | None = None) -> WinScore:
        namespace = f"tender_{tender_id}"
        vector_service = await get_vector_service()
        raw_extraction = await vector_service.get_extraction_result(namespace)
        if not raw_extraction:
            raise ValueError("Tender extraction not found")

        extraction = ExtractionResult(**raw_extraction)
        compliance = await self._get_or_run_compliance(tender_id, namespace, capability_namespace)
        factors = self._compute_factors(extraction, compliance)
        overall_score = round(
            (0.30 * factors.mandatory_requirements_met)
            + (0.20 * factors.budget_alignment)
            + (0.20 * factors.domain_win_rate)
            + (0.15 * factors.deadline_feasibility)
            + (0.15 * factors.capability_coverage),
            2,
        )
        score_without_reasoning = {
            "tender_id": tender_id,
            "overall_score": overall_score,
            "decision": "GO" if overall_score >= 60 else "NO-GO",
            "factors": factors.model_dump(),
        }
        reasoning = await self._generate_reasoning(score_without_reasoning)
        result = WinScore(
            tender_id=tender_id,
            overall_score=overall_score,
            decision=score_without_reasoning["decision"],
            factors=factors,
            reasoning=reasoning,
            scored_at=datetime.now(UTC).isoformat(),
        )
        await vector_service.save_win_score(namespace, result.model_dump())
        return result

    def _load_history(self) -> list[dict[str, Any]]:
        path = Path(__file__).resolve().parents[1] / "data" / "bid_history.json"
        if not path.exists():
            logger.warning("Bid history file missing at %s", path)
            return []
        with path.open("r", encoding="utf-8") as handle:
            data = json.load(handle)
        if not isinstance(data, list):
            raise ValueError("bid_history.json must contain a JSON array")
        return [item for item in data if isinstance(item, dict)]

    async def _get_or_run_compliance(
        self,
        tender_id: str,
        namespace: str,
        capability_namespace: str | None = None,
    ) -> ComplianceResult:
        vector_service = await get_vector_service()
        cached = await vector_service.get_compliance_result(namespace)
        if cached:
            return ComplianceResult(**cached)
        compliance_service = await get_compliance_service()
        return await compliance_service.check(tender_id, capability_namespace=capability_namespace)

    def _compute_factors(
        self,
        extraction: ExtractionResult,
        compliance: ComplianceResult,
    ) -> WinFactors:
        mandatory = self._mandatory_requirements_met(compliance)
        return WinFactors(
            mandatory_requirements_met=mandatory,
            budget_alignment=self._budget_alignment(extraction),
            domain_win_rate=self._domain_win_rate(extraction.domain),
            deadline_feasibility=self._deadline_feasibility(extraction.submission_deadline),
            capability_coverage=mandatory,
        )

    def _mandatory_requirements_met(self, compliance: ComplianceResult) -> float:
        total = len(compliance.items)
        if total == 0:
            return 0.0
        score = ((compliance.pass_count + 0.5 * compliance.partial_count) / total) * 100
        return self._clamp(score)

    def _budget_alignment(self, extraction: ExtractionResult) -> float:
        domain_history = self._history_for_domain(extraction.domain)
        win_budgets = [
            float(item["budget_pkr"])
            for item in domain_history
            if str(item.get("outcome", "")).lower() == "win" and item.get("budget_pkr") is not None
        ]
        if not win_budgets:
            return 60.0

        tender_budget = self._tender_budget(extraction)
        if tender_budget is None or tender_budget <= 0:
            return 60.0

        median_budget = median(win_budgets)
        if median_budget <= 0:
            return 60.0
        deviation = abs(tender_budget - median_budget) / median_budget
        if deviation <= 0.20:
            return 100.0
        if deviation >= 0.80:
            return 0.0
        return self._clamp(100 - ((deviation - 0.20) / 0.60) * 100)

    def _domain_win_rate(self, domain: str) -> float:
        domain_history = self._history_for_domain(domain)
        if len(domain_history) < 3:
            return 50.0
        wins = sum(1 for item in domain_history if str(item.get("outcome", "")).lower() == "win")
        return self._clamp((wins / len(domain_history)) * 100)

    def _deadline_feasibility(self, deadline: Optional[str]) -> float:
        if not deadline:
            return 10.0
        try:
            deadline_date = datetime.fromisoformat(deadline).date()
        except ValueError:
            return 10.0
        days = (deadline_date - datetime.now(UTC).date()).days
        if days <= 0:
            return 10.0
        return self._clamp((days / 30) * 100)

    def _history_for_domain(self, domain: str) -> list[dict[str, Any]]:
        needle = self._normalize_domain(domain)
        return [
            item for item in self.history
            if self._normalize_domain(str(item.get("sector", ""))) == needle
        ]

    def _normalize_domain(self, domain: str) -> str:
        return " ".join(domain.strip().lower().replace("&", "and").split())

    def _tender_budget(self, extraction: ExtractionResult) -> Optional[float]:
        if extraction.budget_min is not None and extraction.budget_max is not None:
            return (float(extraction.budget_min) + float(extraction.budget_max)) / 2
        if extraction.budget_min is not None:
            return float(extraction.budget_min)
        if extraction.budget_max is not None:
            return float(extraction.budget_max)
        return None

    async def _generate_reasoning(self, score_data: dict[str, Any]) -> str:
        llm_service = await get_llm_service()
        llm = await llm_service.llm_pool.get_llm()
        response = await llm.ainvoke(
            [
                SystemMessage(
                    content=REASONING_PROMPT.format(score_json=json.dumps(score_data, sort_keys=True))
                ),
                HumanMessage(content="Write the recommendation paragraph now."),
            ]
        )
        reasoning = str(getattr(response, "content", response)).strip()
        if not self._is_valid_reasoning(reasoning):
            return self._fallback_reasoning(score_data)
        return reasoning.replace("\n", " ")

    def _is_valid_reasoning(self, reasoning: str) -> bool:
        if not reasoning.strip():
            return False
        lines = [line.strip() for line in reasoning.splitlines() if line.strip()]
        if any(line.startswith(("-", "*", "•")) for line in lines):
            return False
        if re.search(r"\d", reasoning):
            return False
        return True

    def _fallback_reasoning(self, score_data: dict[str, Any]) -> str:
        factors = score_data.get("factors", {})
        if not isinstance(factors, dict) or not factors:
            return "The recommendation reflects the combined strength of compliance coverage, commercial fit, domain history, deadline feasibility, and capability evidence."

        labels = {
            "mandatory_requirements_met": "mandatory requirement coverage",
            "budget_alignment": "budget alignment",
            "domain_win_rate": "domain history",
            "deadline_feasibility": "deadline feasibility",
            "capability_coverage": "capability coverage",
        }
        ranked = sorted(
            ((key, float(value)) for key, value in factors.items()),
            key=lambda item: item[1],
            reverse=True,
        )
        strongest = [labels.get(key, key.replace("_", " ")) for key, _ in ranked[:2]]
        weakest = [labels.get(key, key.replace("_", " ")) for key, _ in ranked[-2:]]
        decision = str(score_data.get("decision", "GO"))
        posture = (
            "pursuing the bid"
            if decision == "GO"
            else "holding back unless the weak areas can be improved quickly"
        )
        return (
            f"The recommendation favors {posture} because {strongest[0]} and "
            f"{strongest[1]} are the strongest signals. The main concerns are "
            f"{weakest[0]} and {weakest[1]}, which should be reviewed before committing "
            "proposal effort. Overall, the bid profile reflects the balance between "
            "capability supported by evidence and practical delivery risk."
        )

    def _clamp(self, value: float) -> float:
        return round(max(0.0, min(100.0, float(value))), 2)


_scoring_service: Optional[ScoringService] = None


async def get_scoring_service() -> ScoringService:
    global _scoring_service
    if _scoring_service is None:
        _scoring_service = ScoringService()
    return _scoring_service
