"""F4 Compliance Checker — unit tests (mocked externals)."""

from __future__ import annotations

import asyncio
import json
import unittest
from datetime import UTC, datetime
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi import HTTPException
from fastapi.testclient import TestClient

from chatbot.api.tender import verify_firebase_token
from chatbot.models.api_models import ComplianceItem, ComplianceResult, ExtractionResult, MandatoryRequirement
from chatbot.services.compliance_service import ComplianceParseError, ComplianceService
from main import app


SAMPLE_EXTRACTION = {
    "tender_id": "tender-123",
    "title": "Test Tender",
    "issuing_org": "Gov Org",
    "submission_deadline": "2026-12-31",
    "budget_min": 100000.0,
    "budget_max": 200000.0,
    "currency": "PKR",
    "domain": "IT Services",
    "mandatory_requirements": [
        {"id": "req-001", "text": "ISO 27001 certification required", "category": "legal"},
        {"id": "req-002", "text": "Minimum 5 years experience", "category": "experience"},
        {"id": "req-003", "text": "24/7 support SLA", "category": "technical"},
    ],
    "evaluation_criteria": [],
    "sla_requirements": [],
    "qa_sections": [],
    "kpis": [],
    "uploaded_at": datetime.now(UTC).isoformat(),
    "user_id": "user-abc",
}


def _sample_compliance_result() -> dict[str, Any]:
    items = [
        {
            "requirement_id": "req-001",
            "requirement_text": "ISO 27001 certification required",
            "status": "PASS",
            "evidence": "Company holds ISO 27001 certification.",
            "source_doc": "certifications.pdf",
            "confidence": 0.92,
        },
        {
            "requirement_id": "req-002",
            "requirement_text": "Minimum 5 years experience",
            "status": "PARTIAL",
            "evidence": "Evidence shows 3 years of similar project delivery.",
            "source_doc": "case_study.pdf",
            "confidence": 0.61,
        },
        {
            "requirement_id": "req-003",
            "requirement_text": "24/7 support SLA",
            "status": "FAIL",
            "evidence": "",
            "source_doc": None,
            "confidence": 0.15,
        },
    ]
    return {
        "tender_id": "tender-123",
        "items": items,
        "checked_at": datetime.now(UTC).isoformat(),
        "pass_count": 1,
        "partial_count": 1,
        "fail_count": 1,
    }


class ComplianceServiceUnitTests(unittest.TestCase):
    def setUp(self) -> None:
        self.service = ComplianceService()

    def test_normalize_payload_clamps_confidence_and_status(self) -> None:
        payload = {
            "status": "pass",
            "confidence": 1.5,
            "evidence": "Valid evidence",
            "source_doc": "doc.pdf",
        }
        normalized = self.service._normalize_payload(payload)
        self.assertEqual(normalized["status"], "PASS")
        self.assertEqual(normalized["confidence"], 1.0)

    def test_normalize_payload_fills_evidence_for_pass_partial(self) -> None:
        payload = {"status": "PARTIAL", "confidence": 0.5, "evidence": ""}
        normalized = self.service._normalize_payload(payload)
        self.assertTrue(normalized["evidence"])

    def test_parse_json_strips_markdown_fence(self) -> None:
        raw = '```json\n{"status": "FAIL", "evidence": "", "confidence": 0.1}\n```'
        parsed = self.service._parse_json(raw)
        self.assertEqual(parsed["status"], "FAIL")

    def test_format_evidence_context_empty(self) -> None:
        self.assertIn("No relevant", self.service._format_evidence_context([]))

    def test_format_evidence_context_includes_source(self) -> None:
        text = self.service._format_evidence_context(
            [{"content": "We are ISO certified.", "metadata": {"source_file": "certs.pdf"}}]
        )
        self.assertIn("certs.pdf", text)
        self.assertIn("ISO certified", text)

    def test_format_evidence_context_prefers_available_source_metadata(self) -> None:
        text = self.service._format_evidence_context(
            [
                {"content": "Capability one.", "metadata": {"filename": "profile.pdf"}},
                {"content": "Capability two.", "metadata": {"document_id": "cap-002"}},
                {"content": "Capability three.", "metadata": {}},
            ]
        )
        self.assertIn("profile.pdf", text)
        self.assertIn("cap-002", text)
        self.assertIn("Unknown source", text)

    def test_domain_keyword_match_passes_same_capability_domain(self) -> None:
        payload = self.service._judge_by_capability_domain(
            "Implement ISO 27001 controls and SIEM monitoring.",
            [
                {
                    "content": "Capability: CAP-001 - Cybersecurity",
                    "metadata": {"cap_id": "CAP-001", "domain": "Cybersecurity"},
                }
            ],
        )
        self.assertEqual(payload["status"], "PASS")
        self.assertEqual(payload["source_doc"], "CAP-001")
        self.assertIn("Cybersecurity", payload["evidence"])

    def test_domain_keyword_match_fails_when_domain_keywords_do_not_match(self) -> None:
        payload = self.service._judge_by_capability_domain(
            "Construct reinforced concrete bridges.",
            [
                {
                    "content": "Capability: CAP-001 - Cybersecurity",
                    "metadata": {"cap_id": "CAP-001", "domain": "Cybersecurity"},
                }
            ],
        )
        self.assertEqual(payload["status"], "FAIL")
        self.assertIsNone(payload["source_doc"])


class ComplianceServiceAsyncTests(unittest.IsolatedAsyncioTestCase):
    async def test_check_evaluates_all_requirements_in_parallel(self) -> None:
        service = ComplianceService()

        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.query_by_vector.return_value = [
            {
                "content": "Capability: CAP-001 - Cybersecurity",
                "metadata": {"cap_id": "CAP-001", "domain": "Cybersecurity"},
            }
        ]
        mock_vector.save_compliance_result = AsyncMock()

        mock_llm_service = AsyncMock()
        mock_llm_service.embed_query.return_value = [0.1] * 8

        with (
            patch("chatbot.services.compliance_service.get_vector_service", return_value=mock_vector),
            patch("chatbot.services.compliance_service.get_llm_service", return_value=mock_llm_service),
        ):
            result = await service.check("tender-123")

        self.assertEqual(len(result.items), 3)
        self.assertEqual(result.pass_count + result.partial_count + result.fail_count, 3)
        req_ids = {item.requirement_id for item in result.items}
        self.assertEqual(req_ids, {"req-001", "req-002", "req-003"})
        self.assertGreaterEqual(result.fail_count, 1)
        mock_llm_service.llm_pool.get_llm.assert_not_called()
        mock_vector.save_compliance_result.assert_awaited_once()

    async def test_check_uses_extracted_requirement_identity_not_llm_payload(self) -> None:
        service = ComplianceService()
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = {
            **SAMPLE_EXTRACTION,
            "mandatory_requirements": [
                {"id": "req-actual", "text": "Actual extracted requirement", "category": "technical"}
            ],
        }
        mock_vector.query_by_vector.return_value = []
        mock_vector.save_compliance_result = AsyncMock()

        mock_llm_service = AsyncMock()
        mock_llm_service.embed_query.return_value = [0.2] * 8

        with (
            patch("chatbot.services.compliance_service.get_vector_service", return_value=mock_vector),
            patch("chatbot.services.compliance_service.get_llm_service", return_value=mock_llm_service),
            patch.object(
                service,
                "_judge_by_capability_domain",
                MagicMock(
                    return_value={
                        "status": "PASS",
                        "evidence": "Direct evidence.",
                        "source_doc": "cap-001",
                        "confidence": 0.9,
                    }
                ),
            ),
        ):
            result = await service.check("tender-123")

        self.assertEqual(len(result.items), 1)
        self.assertEqual(result.items[0].requirement_id, "req-actual")
        self.assertEqual(result.items[0].requirement_text, "Actual extracted requirement")
        mock_llm_service.embed_query.assert_awaited_once_with("Actual extracted requirement")

    async def test_check_persists_empty_result_when_no_requirements_extracted(self) -> None:
        service = ComplianceService()
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = {**SAMPLE_EXTRACTION, "mandatory_requirements": []}
        mock_vector.save_compliance_result = AsyncMock()

        with patch("chatbot.services.compliance_service.get_vector_service", return_value=mock_vector):
            result = await service.check("tender-123")

        self.assertEqual(result.items, [])
        self.assertEqual(result.pass_count, 0)
        self.assertEqual(result.partial_count, 0)
        self.assertEqual(result.fail_count, 0)
        mock_vector.query_by_vector.assert_not_called()
        mock_vector.save_compliance_result.assert_awaited_once()

    async def test_check_raises_when_extraction_missing(self) -> None:
        service = ComplianceService()
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = None

        with patch("chatbot.services.compliance_service.get_vector_service", return_value=mock_vector):
            with self.assertRaises(ValueError):
                await service.check("missing-tender")

    async def test_judge_with_retry_raises_after_two_failures(self) -> None:
        service = ComplianceService()
        with patch.object(service, "_call_llm", AsyncMock(return_value="not-json")):
            with self.assertRaises(ComplianceParseError):
                await service._judge_with_retry("req", "ctx")


def _mock_user() -> dict[str, str]:
    return {"uid": "user-abc", "email": "test@example.com"}


class ComplianceApiTests(unittest.TestCase):
    def setUp(self) -> None:
        async def _override_auth() -> dict[str, str]:
            return _mock_user()

        app.dependency_overrides[verify_firebase_token] = _override_auth
        self.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    def test_get_compliance_returns_404_when_not_run(self) -> None:
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_compliance_result.return_value = None

        with patch("chatbot.api.tender.get_vector_service", return_value=mock_vector):
            response = self.client.get("/api/v1/tenders/tender-123/compliance")
        self.assertEqual(response.status_code, 404)

    def test_post_compliance_returns_cached_without_force(self) -> None:
        cached = _sample_compliance_result()
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_compliance_result.return_value = cached
        mock_compliance = AsyncMock()

        with (
            patch("chatbot.api.tender.get_vector_service", return_value=mock_vector),
            patch("chatbot.api.tender.get_compliance_service", return_value=mock_compliance),
        ):
            response = self.client.post("/api/v1/tenders/tender-123/compliance")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body["success"])
        self.assertEqual(body["data"]["pass_count"], 1)
        mock_compliance.check.assert_not_called()

    def test_post_compliance_force_reruns_check(self) -> None:
        cached = _sample_compliance_result()
        fresh = ComplianceResult(
            tender_id="tender-123",
            items=[ComplianceItem(**cached["items"][0])],
            checked_at=datetime.now(UTC).isoformat(),
            pass_count=1,
            partial_count=0,
            fail_count=0,
        )

        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_compliance_result.return_value = cached
        mock_compliance = AsyncMock()
        mock_compliance.check.return_value = fresh

        with (
            patch("chatbot.api.tender.get_vector_service", return_value=mock_vector),
            patch("chatbot.api.tender.get_compliance_service", return_value=mock_compliance),
        ):
            response = self.client.post("/api/v1/tenders/tender-123/compliance?force=true")

        self.assertEqual(response.status_code, 200)
        mock_compliance.check.assert_awaited_once_with("tender-123")

    def test_compliance_endpoints_require_auth(self) -> None:
        app.dependency_overrides.clear()
        for method, path in [
            ("get", "/api/v1/tenders/tender-123/compliance"),
            ("post", "/api/v1/tenders/tender-123/compliance"),
        ]:
            response = getattr(self.client, method)(path)
            self.assertIn(response.status_code, (401, 403), msg=f"{method.upper()} {path}")


class ComplianceModelTests(unittest.TestCase):
    def test_compliance_item_validates_status_literal(self) -> None:
        item = ComplianceItem(
            requirement_id="req-001",
            requirement_text="Test",
            status="PASS",
            evidence="Evidence text",
            confidence=0.9,
        )
        self.assertEqual(item.status, "PASS")

    def test_extraction_result_round_trip(self) -> None:
        model = ExtractionResult(**SAMPLE_EXTRACTION)
        self.assertEqual(len(model.mandatory_requirements), 3)
        self.assertIsInstance(model.mandatory_requirements[0], MandatoryRequirement)


if __name__ == "__main__":
    unittest.main()
