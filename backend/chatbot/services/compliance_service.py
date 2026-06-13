import asyncio
import json
import logging
import re
from datetime import UTC, datetime
from typing import Any, Optional

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import ValidationError

from chatbot.models.api_models import ComplianceItem, ComplianceResult, ExtractionResult, MandatoryRequirement
from chatbot.services.llm_service import get_llm_service
from chatbot.services.vector_service import CAPABILITY_LIBRARY_NS, VectorStoreService, get_vector_service

logger = logging.getLogger(__name__)

COMPLIANCE_SYSTEM_PROMPT = """
You are a procurement compliance auditor evaluating whether a company's past project
portfolio demonstrates the capability to meet a specific RFP requirement.

Requirement:
__REQUIREMENT_TEXT__

Company capability evidence (past projects from their portfolio):
__EVIDENCE_CONTEXT__

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
HOW TO INTERPRET THE EVIDENCE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
The evidence consists of past project entries from the company's capability library.
Each entry shows: domain, domain expertise keywords, certifications, year, value, and client type.

Use this reasoning framework:
- PASS: The company has delivered projects in the SAME domain as the requirement,
  with the right certifications and/or domain expertise keywords that directly
  address the requirement. Example: requirement asks for ISO 27001 SIEM deployment
  → company has Cybersecurity projects with ISO 27001 certification.

- PARTIAL: The company has RELATED domain experience that shows transferable capability,
  or has the right domain but lacks the specific certification or scale. Example:
  requirement asks for bilingual ERP with AD integration → company has ERP projects
  but no explicit mention of bilingual/AD. Infer from domain match.

- FAIL: No relevant domain match at all. The company's portfolio is entirely
  unrelated to the requirement domain (e.g. asking for cybersecurity but company
  only has road construction projects).

DO NOT require the evidence to literally describe every technical feature of the
requirement. Portfolio entries describe WHAT was delivered at a project level,
not every technical detail of the implementation.

Return ONLY a valid JSON object — no markdown, no commentary:
{
  "status": "PASS" | "PARTIAL" | "FAIL",
  "evidence": "one or two sentences citing the specific capability evidence —
               mention the Cap ID, domain, certification, or client type",
  "source_doc": "Cap ID of the most relevant project, or null",
  "confidence": 0.0-1.0
}

Confidence guide:
- 0.8-1.0: Strong domain + certification match
- 0.5-0.79: Domain match, partial certification or scale gap
- 0.2-0.49: Weak domain overlap only
- 0.0-0.19: No relevant match (FAIL)
"""



class ComplianceParseError(Exception):
    """Raised when a compliance LLM response cannot be parsed."""


class ComplianceService:
    async def check(self, tender_id: str, capability_namespace: str | None = None) -> ComplianceResult:
        namespace = f"tender_{tender_id}"
        vector_service = await get_vector_service()
        raw_extraction = await vector_service.get_extraction_result(namespace)
        if not raw_extraction:
            raise ValueError("Tender extraction not found")

        # Determine which namespace holds the capability library vectors.
        # The upload endpoint stores them under the user's UID, so callers
        # should pass that as capability_namespace.  Fall back to the
        # well-known constant if nothing is supplied.
        cap_ns = capability_namespace or CAPABILITY_LIBRARY_NS

        extraction = ExtractionResult(**raw_extraction)
        tasks = [
            self._check_requirement(requirement, cap_ns)
            for requirement in extraction.mandatory_requirements
        ]
        items = await asyncio.gather(*tasks)
        result = ComplianceResult(
            tender_id=tender_id,
            items=items,
            checked_at=datetime.now(UTC).isoformat(),
            pass_count=sum(1 for item in items if item.status == "PASS"),
            partial_count=sum(1 for item in items if item.status == "PARTIAL"),
            fail_count=sum(1 for item in items if item.status == "FAIL"),
        )
        await vector_service.save_compliance_result(namespace, result.model_dump())
        return result

    async def _check_requirement(self, requirement: MandatoryRequirement, capability_namespace: str) -> ComplianceItem:
        llm_service = await get_llm_service()
        vector_service = await get_vector_service()
        embedding = await llm_service.embed_query(requirement.text)
        matches = await vector_service.query_by_vector(
            embedding,
            capability_namespace,
            top_k=5,
        )
        payload = self._judge_by_capability_domain(requirement.text, matches)
        payload["requirement_id"] = requirement.id
        payload["requirement_text"] = requirement.text
        payload = self._normalize_payload(payload)
        return ComplianceItem(**payload)

    def _judge_by_capability_domain(
        self, requirement_text: str, matches: list[dict[str, Any]]
    ) -> dict[str, Any]:
        for match in matches:
            metadata = match.get("metadata", {})
            domain = str(metadata.get("domain") or "").strip()
            if not domain:
                domain = self._domain_from_content(str(match.get("content") or ""))
            if not domain:
                continue
            if not self._matches_domain_keywords(requirement_text, domain):
                continue

            cap_id = (
                metadata.get("cap_id")
                or metadata.get("document_id")
                or metadata.get("source_file")
                or metadata.get("filename")
                or domain
            )
            
            content = str(match.get("content", ""))
            summary = ""
            for line in content.split('\n'):
                if line.startswith("Project Summary:"):
                    summary = line.replace("Project Summary:", "").strip()
                    break
                elif line.startswith("Summary:"):
                    summary = line.replace("Summary:", "").strip()
                    break
                    
            evidence_desc = f" - {summary}" if summary else ""

            return {
                "status": "PASS",
                "evidence": (
                    f"Matched capability library domain '{domain}' for {cap_id}{evidence_desc}. "
                    f"The requirement contains keywords associated with the same domain."
                ),
                "source_doc": str(cap_id),
                "confidence": 1.0,
            }

        return {
            "status": "FAIL",
            "evidence": "No retrieved capability library record had domain keywords matching this requirement.",
            "source_doc": None,
            "confidence": 0.0,
        }

    def _domain_from_content(self, content: str) -> str:
        match = re.search(r"Capability:\s*[^-\n]+[-—]\s*([^\n]+)", content)
        return match.group(1).strip() if match else ""

    def _matches_domain_keywords(self, requirement_text: str, domain: str) -> bool:
        requirement_norm = self._normalize_text(requirement_text)
        requirement_tokens = set(requirement_norm.split())
        domain_norm = self._normalize_text(domain)
        if domain_norm and domain_norm in requirement_norm:
            return True

        keyword_text = VectorStoreService._DOMAIN_KEYWORDS.get(domain, domain)
        for raw_term in [domain, *keyword_text.split(",")]:
            term_norm = self._normalize_text(raw_term)
            if not term_norm:
                continue
            if term_norm in requirement_norm:
                return True
            term_tokens = [
                token for token in term_norm.split()
                if len(token) >= 3 and token not in {"and", "the", "with", "for"}
            ]
            if not term_tokens:
                continue
            if len(term_tokens) == 1 and term_tokens[0] in requirement_tokens:
                return True
            overlap = requirement_tokens.intersection(term_tokens)
            if len(overlap) >= min(2, len(term_tokens)):
                return True
        return False

    def _normalize_text(self, text: str) -> str:
        return " ".join(re.sub(r"[^a-z0-9]+", " ", text.lower()).split())

    def _format_evidence_context(self, matches: list[dict[str, Any]]) -> str:
        if not matches:
            return "No relevant capability evidence found."
        parts: list[str] = []
        for idx, match in enumerate(matches, start=1):
            metadata = match.get("metadata", {})
            source = (
                metadata.get("source_file")
                or metadata.get("filename")
                or metadata.get("document_id")
                or "Unknown source"
            )
            parts.append(f"[{idx}] Source: {source}\n{match.get('content', '')}")
        return "\n\n".join(parts)

    async def _judge_with_retry(self, requirement_text: str, evidence_context: str) -> dict[str, Any]:
        last_error: Optional[Exception] = None
        for attempt in range(2):
            try:
                raw = await self._call_llm(requirement_text, evidence_context, retry=attempt > 0)
                return self._parse_json(raw)
            except (json.JSONDecodeError, ValidationError, TypeError, ValueError) as exc:
                last_error = exc
                logger.warning("Compliance parse attempt %s failed: %s", attempt + 1, exc)
        raise ComplianceParseError("Compliance failed - could not parse LLM output") from last_error

    async def _call_llm(self, requirement_text: str, evidence_context: str, retry: bool) -> str:
        llm_service = await get_llm_service()
        llm = await llm_service.llm_pool.get_llm()
        prompt = (
            COMPLIANCE_SYSTEM_PROMPT
            .replace("__REQUIREMENT_TEXT__", requirement_text)
            .replace("__EVIDENCE_CONTEXT__", evidence_context)
        )
        if retry:
            prompt += "\nYour previous response was malformed. Return only valid JSON."
        response = await llm.ainvoke(
            [
                SystemMessage(content=prompt),
                HumanMessage(content="Return the compliance judgment JSON now."),
            ]
        )
        return str(getattr(response, "content", response))

    def _parse_json(self, raw: str) -> dict[str, Any]:
        text = raw.strip()
        if text.startswith("```"):
            text = text.strip("`")
            if text.startswith("json"):
                text = text[4:].strip()
        data = json.loads(text)
        if not isinstance(data, dict):
            raise TypeError("Compliance response was not a JSON object")
        return data

    def _normalize_payload(self, payload: dict[str, Any]) -> dict[str, Any]:
        status = str(payload.get("status") or "FAIL").upper()
        if status not in {"PASS", "PARTIAL", "FAIL"}:
            status = "FAIL"
        confidence = float(payload.get("confidence") or 0.0)
        payload["status"] = status
        payload["confidence"] = max(0.0, min(1.0, confidence))
        payload["evidence"] = str(payload.get("evidence") or "")
        if status in {"PASS", "PARTIAL"} and not payload["evidence"]:
            payload["evidence"] = "Relevant evidence was identified, but the model did not provide a summary."
        payload["source_doc"] = payload.get("source_doc") or None
        return payload


_compliance_service: Optional[ComplianceService] = None


async def get_compliance_service() -> ComplianceService:
    global _compliance_service
    if _compliance_service is None:
        _compliance_service = ComplianceService()
    return _compliance_service
