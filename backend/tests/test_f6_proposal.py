"""F6 Proposal Generator tests."""

from __future__ import annotations

import json
import unittest
from datetime import UTC, datetime
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi.testclient import TestClient

from chatbot.api.tender import verify_firebase_token
from chatbot.models.api_models import ExtractionResult, ProposalResult, ProposalSection, QASection
from chatbot.services.proposal_service import ProposalService
from main import app


SAMPLE_EXTRACTION: dict[str, Any] = {
    "tender_id": "tender-123",
    "title": "National IT Infrastructure RFP",
    "issuing_org": "Ministry of Finance",
    "submission_deadline": "2026-06-30",
    "budget_min": 100_000_000.0,
    "budget_max": 120_000_000.0,
    "currency": "PKR",
    "domain": "IT Services",
    "mandatory_requirements": [],
    "evaluation_criteria": [],
    "sla_requirements": [],
    "qa_sections": [
        {"section_id": "sec-001", "question": "Describe your helpdesk setup."},
        {"section_id": "sec-002", "question": "Detail your cybersecurity standards."},
    ],
    "kpis": [],
    "uploaded_at": "2026-06-11T12:00:00Z",
    "user_id": "user-abc",
}


SAMPLE_PROPOSAL_RESULT: dict[str, Any] = {
    "tender_id": "tender-123",
    "sections": [
        {
            "section_id": "sec-001",
            "question": "Describe your helpdesk setup.",
            "draft": "Initial helpdesk draft. " * 30,  # ~150 words
            "evidence_used": ["helpdesk_manual.pdf"],
            "is_edited": False,
            "last_edited_at": None,
            "word_count": 150,
        },
        {
            "section_id": "sec-002",
            "question": "Detail your cybersecurity standards.",
            "draft": "Initial cyber standards draft. " * 30,  # ~150 words
            "evidence_used": ["iso27001_cert.pdf"],
            "is_edited": False,
            "last_edited_at": None,
            "word_count": 150,
        },
    ],
    "generated_at": "2026-06-11T13:00:00Z",
    "total_sections": 2,
    "edited_count": 0,
}


def _mock_user() -> dict[str, str]:
    return {"uid": "user-abc", "email": "test@example.com"}


class ProposalServiceUnitTests(unittest.IsolatedAsyncioTestCase):
    async def test_generate_all_runs_parallel_and_stores(self) -> None:
        service = ProposalService()
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.query_by_vector.side_effect = [
            # Queries for sec-001
            [{"metadata": {"source_doc": "helpdesk_manual.pdf"}, "content": "Helpdesk content"}],
            [{"metadata": {"source_doc": "tender_spec.pdf"}, "content": "SLA content"}],
            # Queries for sec-002
            [{"metadata": {"source_doc": "iso27001_cert.pdf"}, "content": "Cyber standards content"}],
            [{"metadata": {"source_doc": "tender_spec.pdf"}, "content": "SLA content"}],
        ]
        mock_vector.save_proposal_result = AsyncMock()

        mock_llm_service = AsyncMock()
        mock_llm_service.embed_query.return_value = [0.1] * 1536

        mock_llm = AsyncMock()
        # Mock LLM returning draft response
        mock_llm.ainvoke.return_value = MagicMock(
            content="Our helpdesk operates 24/7 with trained engineers. " * 30
        )

        with (
            patch("chatbot.services.proposal_service.get_vector_service", return_value=mock_vector),
            patch("chatbot.services.proposal_service.get_llm_service", return_value=mock_llm_service),
            patch.object(service, "_proposal_llm", return_value=mock_llm),
        ):
            result = await service.generate_all("tender-123")

        self.assertEqual(result.tender_id, "tender-123")
        self.assertEqual(len(result.sections), 2)
        self.assertEqual(result.sections[0].section_id, "sec-001")
        self.assertEqual(result.sections[1].section_id, "sec-002")
        self.assertGreaterEqual(result.sections[0].word_count, 150)
        self.assertLessEqual(result.sections[0].word_count, 400)
        self.assertIn("helpdesk_manual.pdf", result.sections[0].evidence_used)
        mock_vector.save_proposal_result.assert_awaited_once()

    async def test_regenerate_section_updates_single_section(self) -> None:
        service = ProposalService()
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_proposal_result.return_value = SAMPLE_PROPOSAL_RESULT
        mock_vector.query_by_vector.side_effect = [
            [{"metadata": {"source_doc": "helpdesk_manual.pdf"}, "content": "Helpdesk content"}],
            [{"metadata": {"source_doc": "tender_spec.pdf"}, "content": "SLA content"}],
        ]
        mock_vector.save_proposal_result = AsyncMock()

        mock_llm_service = AsyncMock()
        mock_llm_service.embed_query.return_value = [0.1] * 1536

        mock_llm = AsyncMock()
        mock_llm.ainvoke.return_value = MagicMock(
            content="Regenerated helpdesk content. " * 30
        )

        with (
            patch("chatbot.services.proposal_service.get_vector_service", return_value=mock_vector),
            patch("chatbot.services.proposal_service.get_llm_service", return_value=mock_llm_service),
            patch.object(service, "_proposal_llm", return_value=mock_llm),
        ):
            updated_section = await service.regenerate_section("tender-123", "sec-001")

        self.assertEqual(updated_section.section_id, "sec-001")
        self.assertIn("Regenerated helpdesk content", updated_section.draft)
        self.assertFalse(updated_section.is_edited)
        mock_vector.save_proposal_result.assert_awaited_once()

        # Check call arguments to confirm that other section wasn't modified
        saved_call_args = mock_vector.save_proposal_result.call_args[0][1]
        self.assertEqual(saved_call_args["sections"][0]["draft"], updated_section.draft)
        self.assertEqual(
            saved_call_args["sections"][1]["draft"],
            SAMPLE_PROPOSAL_RESULT["sections"][1]["draft"]
        )

    async def test_update_section_saves_manual_edit(self) -> None:
        service = ProposalService()
        mock_vector = AsyncMock()
        mock_vector.get_proposal_result.return_value = SAMPLE_PROPOSAL_RESULT
        mock_vector.save_proposal_result = AsyncMock()

        with patch("chatbot.services.proposal_service.get_vector_service", return_value=mock_vector):
            updated = await service.update_section("tender-123", "sec-001", "This is a custom draft by bid manager.")

        self.assertEqual(updated.section_id, "sec-001")
        self.assertEqual(updated.draft, "This is a custom draft by bid manager.")
        self.assertTrue(updated.is_edited)
        self.assertIsNotNone(updated.last_edited_at)
        mock_vector.save_proposal_result.assert_awaited_once()


class ProposalApiTests(unittest.TestCase):
    def setUp(self) -> None:
        async def _override_auth() -> dict[str, str]:
            return _mock_user()

        app.dependency_overrides[verify_firebase_token] = _override_auth
        self.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    def test_get_proposal_returns_404_when_not_generated(self) -> None:
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_proposal_result.return_value = None

        with patch("chatbot.api.tender.get_vector_service", return_value=mock_vector):
            response = self.client.get("/api/v1/tenders/tender-123/proposal")
        self.assertEqual(response.status_code, 404)

    def test_post_generate_returns_cached_without_force(self) -> None:
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_proposal_result.return_value = SAMPLE_PROPOSAL_RESULT
        mock_proposal_service = AsyncMock()

        with (
            patch("chatbot.api.tender.get_vector_service", return_value=mock_vector),
            patch("chatbot.api.tender.get_proposal_service", return_value=mock_proposal_service),
        ):
            response = self.client.post("/api/v1/tenders/tender-123/proposal/generate")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["data"]["sections"]), 2)
        mock_proposal_service.generate_all.assert_not_called()

    def test_post_generate_force_recomputes(self) -> None:
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        mock_vector.get_proposal_result.return_value = SAMPLE_PROPOSAL_RESULT
        mock_proposal_service = AsyncMock()
        mock_proposal_service.generate_all.return_value = ProposalResult(**SAMPLE_PROPOSAL_RESULT)

        with (
            patch("chatbot.api.tender.get_vector_service", return_value=mock_vector),
            patch("chatbot.api.tender.get_proposal_service", return_value=mock_proposal_service),
        ):
            response = self.client.post("/api/v1/tenders/tender-123/proposal/generate?force=true")

        self.assertEqual(response.status_code, 200)
        mock_proposal_service.generate_all.assert_awaited_once_with("tender-123")

    def test_patch_section_does_not_call_llm(self) -> None:
        mock_vector = AsyncMock()
        mock_vector.get_extraction_result.return_value = SAMPLE_EXTRACTION
        
        updated_section = ProposalSection(
            section_id="sec-001",
            question="Describe your helpdesk setup.",
            draft="Updated text",
            evidence_used=["helpdesk_manual.pdf"],
            is_edited=True,
            last_edited_at="2026-06-11T14:00:00Z",
            word_count=2,
        )
        mock_proposal_service = AsyncMock()
        mock_proposal_service.update_section.return_value = updated_section

        with (
            patch("chatbot.api.tender.get_vector_service", return_value=mock_vector),
            patch("chatbot.api.tender.get_proposal_service", return_value=mock_proposal_service),
        ):
            response = self.client.patch(
                "/api/v1/tenders/tender-123/proposal/sec-001",
                json={"draft": "Updated text"}
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["draft"], "Updated text")
        self.assertTrue(response.json()["data"]["is_edited"])
        mock_proposal_service.update_section.assert_awaited_once_with("tender-123", "sec-001", "Updated text")

    def test_proposal_endpoints_require_auth(self) -> None:
        app.dependency_overrides.clear()
        paths = [
            ("get", "/api/v1/tenders/tender-123/proposal"),
            ("post", "/api/v1/tenders/tender-123/proposal/generate"),
            ("post", "/api/v1/tenders/tender-123/proposal/sec-001/regenerate"),
            ("patch", "/api/v1/tenders/tender-123/proposal/sec-001"),
        ]
        for method, path in paths:
            if method == "patch":
                response = getattr(self.client, method)(path, json={"draft": "test"})
            else:
                response = getattr(self.client, method)(path)
            self.assertIn(response.status_code, (401, 403), msg=f"{method.upper()} {path}")


if __name__ == "__main__":
    unittest.main()
