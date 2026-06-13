"""F5 Win Probability tests."""

from __future__ import annotations

import json
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi.testclient import TestClient

from chatbot.api.tender import verify_firebase_token
from chatbot.models.api_models import ComplianceItem, ComplianceResult, ExtractionResult, WinFactors
from chatbot.services.scoring_service import ScoringService
from main import app


SAMPLE_EXTRACTION: dict[str, Any] = {
    "tender_id": "tender-123",
    "title": "National IT Infrastructure RFP",
    "issuing_org": "Ministry of Finance",
    "submission_deadline": (datetime.now(UTC).date() + timedelta(days=15)).isoformat(),
    "budget_min": 100_000_000.0,
    "budget_max": 120_000_000.0,
    "currency": "PKR",
    "domain": "IT Services",
    "mandatory_requirements": [
        {"id": "req-001", "text": "ISO 27001 certification", "category": "legal"},
        {"id": "req-002", "text": "Help desk coverage", "category": "technical"},
    ],
    "evaluation_criteria": [],
    "sla_requirements": [],
    "qa_sections": [],
    "kpis": [],
    "uploaded_at": datetime.now(UTC).isoformat(),
    "user_id": "user-abc",
}


def _sample_compliance() -> ComplianceResult:
    return ComplianceResult(
        tender_id="tender-123",
        items=[
            ComplianceItem(
                requirement_id="req-001",
                requirement_text="ISO 27001 certification",
                status="PASS",
                evidence="Certificate evidence.",
                source_doc="certs.pdf",
                confidence=0.9,
            ),
            ComplianceItem(
                requirement_id="req-002",
                requirement_text="Help desk coverage",
                status="PARTIAL",
                evidence="Support evidence.",
                source_doc="support.pdf",
                confidence=0.7,
            ),
        ],
        checked_at=datetime.now(UTC).isoformat(),
        pass_count=1,
        partial_count=1,
        fail_count=0,
    )


def _mock_user() -> dict[str, str]:
    return {"uid": "user-abc", "email": "test@example.com"}


class ScoringServiceUnitTests(unittest.IsolatedAsyncioTestCase):
    async def test_score_matches_weighted_formula_and_persists(self) -> None:
        service = ScoringService()
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_compliance_result.return_value = _sample_compliance().model_dump()
        mock_vector.save_win_score = AsyncMock()

        mock_llm_service = AsyncMock()
        mock_llm = AsyncMock()
        mock_llm.ainvoke.return_value = MagicMock(
            content="This is concise prose explaining the recommendation without numeric details."
        )
        mock_llm_service.llm_pool.get_llm.return_value = mock_llm

        with (
            patch("chatbot.services.scoring_service.get_vector_service", return_value=mock_vector),
            patch("chatbot.services.scoring_service.get_llm_service", return_value=mock_llm_service),
        ):
            result = await service.score("tender-123")

        factors = result.factors
        expected = (
            0.30 * factors.mandatory_requirements_met
            + 0.20 * factors.budget_alignment
            + 0.20 * factors.domain_win_rate
            + 0.15 * factors.deadline_feasibility
            + 0.15 * factors.capability_coverage
        )
        self.assertGreaterEqual(result.overall_score, 0)
        self.assertLessEqual(result.overall_score, 100)
        self.assertAlmostEqual(result.overall_score, expected, delta=0.5)
        self.assertEqual(result.decision, "GO" if result.overall_score >= 60 else "NO-GO")
        for value in result.factors.model_dump().values():
            self.assertGreaterEqual(value, 0)
            self.assertLessEqual(value, 100)
        mock_llm.ainvoke.assert_awaited_once()
        mock_vector.save_win_score.assert_awaited_once()

    async def test_missing_compliance_auto_triggers_check(self) -> None:
        service = ScoringService()
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_compliance_result.return_value = None
        mock_vector.save_win_score = AsyncMock()

        mock_compliance_service = AsyncMock()
        mock_compliance_service.check.return_value = _sample_compliance()

        mock_llm_service = AsyncMock()
        mock_llm = AsyncMock()
        mock_llm.ainvoke.return_value = MagicMock(
            content="This is concise prose explaining the recommendation without numeric details."
        )
        mock_llm_service.llm_pool.get_llm.return_value = mock_llm

        with (
            patch("chatbot.services.scoring_service.get_vector_service", return_value=mock_vector),
            patch("chatbot.services.scoring_service.get_compliance_service", return_value=mock_compliance_service),
            patch("chatbot.services.scoring_service.get_llm_service", return_value=mock_llm_service),
        ):
            await service.score("tender-123")

        mock_compliance_service.check.assert_awaited_once_with("tender-123")

    def test_domain_with_fewer_than_three_records_defaults_to_fifty(self) -> None:
        service = ScoringService()
        self.assertEqual(service._domain_win_rate("No Such Domain"), 50.0)

    def test_mandatory_requirements_met_weights_partial_as_half_credit(self) -> None:
        service = ScoringService()
        compliance = ComplianceResult(
            tender_id="tender-123",
            items=[
                ComplianceItem(
                    requirement_id="req-001",
                    requirement_text="Pass",
                    status="PASS",
                    evidence="Evidence.",
                    confidence=0.9,
                ),
                ComplianceItem(
                    requirement_id="req-002",
                    requirement_text="Partial",
                    status="PARTIAL",
                    evidence="Evidence.",
                    confidence=0.6,
                ),
                ComplianceItem(
                    requirement_id="req-003",
                    requirement_text="Fail",
                    status="FAIL",
                    evidence="",
                    confidence=0.1,
                ),
            ],
            checked_at=datetime.now(UTC).isoformat(),
            pass_count=1,
            partial_count=1,
            fail_count=1,
        )

        self.assertEqual(service._mandatory_requirements_met(compliance), 50.0)

    def test_mandatory_requirements_met_returns_zero_for_empty_compliance(self) -> None:
        service = ScoringService()
        compliance = ComplianceResult(
            tender_id="tender-123",
            items=[],
            checked_at=datetime.now(UTC).isoformat(),
            pass_count=0,
            partial_count=0,
            fail_count=0,
        )
        self.assertEqual(service._mandatory_requirements_met(compliance), 0.0)

    def test_budget_alignment_scores_against_median_winning_budget(self) -> None:
        service = ScoringService()
        service.history = [
            {"sector": "IT & Services", "outcome": "win", "budget_pkr": 100.0},
            {"sector": "IT and Services", "outcome": "win", "budget_pkr": 100.0},
            {"sector": "IT and Services", "outcome": "loss", "budget_pkr": 500.0},
        ]
        exact_budget = ExtractionResult(**{**SAMPLE_EXTRACTION, "domain": "IT and Services", "budget_min": 100.0, "budget_max": 100.0})
        near_budget = ExtractionResult(**{**SAMPLE_EXTRACTION, "domain": "IT and Services", "budget_min": 140.0, "budget_max": 140.0})
        far_budget = ExtractionResult(**{**SAMPLE_EXTRACTION, "domain": "IT and Services", "budget_min": 180.0, "budget_max": 180.0})

        self.assertEqual(service._budget_alignment(exact_budget), 100.0)
        self.assertAlmostEqual(service._budget_alignment(near_budget), 66.67)
        self.assertEqual(service._budget_alignment(far_budget), 0.0)

    def test_null_deadline_defaults_to_ten(self) -> None:
        service = ScoringService()
        self.assertEqual(service._deadline_feasibility(None), 10.0)

    def test_deadline_feasibility_clamps_future_and_handles_invalid_dates(self) -> None:
        service = ScoringService()
        future = (datetime.now(UTC).date() + timedelta(days=60)).isoformat()
        past = (datetime.now(UTC).date() - timedelta(days=1)).isoformat()

        self.assertEqual(service._deadline_feasibility(future), 100.0)
        self.assertEqual(service._deadline_feasibility(past), 10.0)
        self.assertEqual(service._deadline_feasibility("not-a-date"), 10.0)

    async def test_score_decision_is_go_at_exact_sixty_threshold(self) -> None:
        service = ScoringService()
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_compliance_result.return_value = _sample_compliance().model_dump()
        mock_vector.save_win_score = AsyncMock()

        with (
            patch("chatbot.services.scoring_service.get_vector_service", return_value=mock_vector),
            patch.object(
                service,
                "_compute_factors",
                return_value=WinFactors(
                    mandatory_requirements_met=60.0,
                    budget_alignment=60.0,
                    domain_win_rate=60.0,
                    deadline_feasibility=60.0,
                    capability_coverage=60.0,
                ),
            ),
            patch.object(service, "_generate_reasoning", AsyncMock(return_value="Concise prose recommendation.")),
        ):
            result = await service.score("tender-123")

        self.assertEqual(result.overall_score, 60.0)
        self.assertEqual(result.decision, "GO")
        mock_vector.save_win_score.assert_awaited_once()

    async def test_score_decision_is_no_go_below_sixty_threshold(self) -> None:
        service = ScoringService()
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_compliance_result.return_value = _sample_compliance().model_dump()
        mock_vector.save_win_score = AsyncMock()

        with (
            patch("chatbot.services.scoring_service.get_vector_service", return_value=mock_vector),
            patch.object(
                service,
                "_compute_factors",
                return_value=WinFactors(
                    mandatory_requirements_met=59.99,
                    budget_alignment=59.99,
                    domain_win_rate=59.99,
                    deadline_feasibility=59.99,
                    capability_coverage=59.99,
                ),
            ),
            patch.object(service, "_generate_reasoning", AsyncMock(return_value="Concise prose recommendation.")),
        ):
            result = await service.score("tender-123")

        self.assertEqual(result.overall_score, 59.99)
        self.assertEqual(result.decision, "NO-GO")
        mock_vector.save_win_score.assert_awaited_once()

    def test_invalid_reasoning_gets_deterministic_prose_fallback(self) -> None:
        service = ScoringService()
        fallback = service._fallback_reasoning(
            {
                "decision": "GO",
                "factors": {
                    "mandatory_requirements_met": 80,
                    "budget_alignment": 50,
                    "domain_win_rate": 40,
                    "deadline_feasibility": 90,
                    "capability_coverage": 80,
                },
            }
        )
        self.assertFalse(service._is_valid_reasoning("- Bullet\n- Another"))
        self.assertFalse(service._is_valid_reasoning("Score is 82 percent."))
        self.assertTrue(fallback)
        self.assertNotIn("-", fallback)
        self.assertIsNone(__import__("re").search(r"\d", fallback))

    def test_bid_history_seed_has_numeric_budget_values(self) -> None:
        path = Path(__file__).resolve().parents[1] / "chatbot" / "data" / "bid_history.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(len(data), 120)
        self.assertTrue(all(isinstance(item.get("budget_pkr"), (int, float)) for item in data))


class ScoringApiTests(unittest.TestCase):
    def setUp(self) -> None:
        async def _override_auth() -> dict[str, str]:
            return _mock_user()

        app.dependency_overrides[verify_firebase_token] = _override_auth
        self.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    def test_get_score_returns_404_when_not_run(self) -> None:
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_win_score.return_value = None

        with patch("chatbot.api.tender.get_vector_service", return_value=mock_vector):
            response = self.client.get("/api/v1/tenders/tender-123/score")
        self.assertEqual(response.status_code, 404)

    def test_post_score_returns_cached_without_force(self) -> None:
        cached = {
            "tender_id": "tender-123",
            "overall_score": 75.0,
            "decision": "GO",
            "factors": {
                "mandatory_requirements_met": 80.0,
                "budget_alignment": 70.0,
                "domain_win_rate": 60.0,
                "deadline_feasibility": 90.0,
                "capability_coverage": 80.0,
            },
            "reasoning": "Concise prose recommendation.",
            "scored_at": datetime.now(UTC).isoformat(),
        }
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_win_score.return_value = cached
        mock_scoring = AsyncMock()

        with (
            patch("chatbot.api.tender.get_vector_service", return_value=mock_vector),
            patch("chatbot.api.tender.get_scoring_service", return_value=mock_scoring),
        ):
            response = self.client.post("/api/v1/tenders/tender-123/score")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["overall_score"], 75.0)
        mock_scoring.score.assert_not_called()

    def test_post_score_force_recomputes(self) -> None:
        fresh = {
            "tender_id": "tender-123",
            "overall_score": 55.0,
            "decision": "NO-GO",
            "factors": {
                "mandatory_requirements_met": 50.0,
                "budget_alignment": 50.0,
                "domain_win_rate": 50.0,
                "deadline_feasibility": 70.0,
                "capability_coverage": 50.0,
            },
            "reasoning": "Concise prose recommendation.",
            "scored_at": datetime.now(UTC).isoformat(),
        }
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_win_score.return_value = fresh
        mock_scoring = AsyncMock()
        mock_scoring.score.return_value = fresh

        with (
            patch("chatbot.api.tender.get_vector_service", return_value=mock_vector),
            patch("chatbot.api.tender.get_scoring_service", return_value=mock_scoring),
        ):
            response = self.client.post("/api/v1/tenders/tender-123/score?force=true")

        self.assertEqual(response.status_code, 200)
        mock_scoring.score.assert_awaited_once_with("tender-123")

    def test_score_endpoints_require_auth(self) -> None:
        app.dependency_overrides.clear()
        for method, path in [
            ("get", "/api/v1/tenders/tender-123/score"),
            ("post", "/api/v1/tenders/tender-123/score"),
        ]:
            response = getattr(self.client, method)(path)
            self.assertIn(response.status_code, (401, 403), msg=f"{method.upper()} {path}")


if __name__ == "__main__":
    unittest.main()
