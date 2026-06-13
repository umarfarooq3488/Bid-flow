import asyncio
import os
import re
import logging
from datetime import UTC, datetime
from typing import Any, Optional

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI

from chatbot.models.api_models import ExtractionResult, ProposalResult, ProposalSection
from chatbot.core.config import settings
from chatbot.services.llm_service import get_llm_service
from chatbot.services.vector_service import CAPABILITY_LIBRARY_NS, get_vector_service

logger = logging.getLogger(__name__)

COVER_LETTER_TEMPLATE = """
Dear Sir/Madam,

Having examined the Solicitation Documents, the receipt of which is hereby duly
acknowledged, {FIRM_NAME} undersigned, offer to provide consulting for
{RFP_REFERENCE_NUMBER} to {ISSUING_ORGANIZATION} in accordance with the Price
Schedule attached herewith and made part of this proposal.

{FIRM_NAME} undertake, if our proposal is accepted, to commence and complete
delivery of all services specified in the contract within the time frame stipulated.

{FIRM_NAME} agree to abide by this proposal for a period of {VALIDITY_DAYS} days
from date fixed for opening of proposal in the invitation for proposal, and it shall
remain binding upon us and may be accepted at any time before the expiration of
that period.

We understand that you are not bound to accept any or all proposals you may receive.
We also accept all terms and conditions of the RFP. We undertake that we will
initiate the delivery of Services as per {ISSUING_ORGANIZATION}'s request, if our
proposal is accepted.

{FIRM_NAME} hereby confirms that it has not been involved and has no association
in any manner whatsoever related to any act of terrorism or terrorist
organization(s)/person(s) listed in any country and also in NACTA Schedules I & IV
lists for proscribed companies and individuals and UN terror list.

We understand that you are not bound to accept any proposal you receive.

Dated: this ______ day of {SUBMISSION_YEAR}

Yours sincerely,

_______________________________
Signature
Name and title of signatory

_______________________________
Name, Designation and Signature of the firm's authorized Representative
"""

PROPOSAL_GENERATION_SYSTEM_PROMPT = """
You are a senior bid writer producing a formal proposal response on behalf of a
company bidding for a government or enterprise procurement contract.

Every generated proposal MUST begin with a Proposal Submission Cover Letter section
(resolved from the standard cover letter template with tender and company metadata).
That cover letter is prepended separately — do not duplicate it in your response.

For the remaining sections, write coherent professional responses that address the
tender requirements and qa_sections using evidence from the company capability library.
Use formal procurement language. Do not hallucinate capabilities not present in the
evidence. Each paragraph must be separated by exactly one blank line.
Do not include headings, bullet points, JSON, or preamble — return only paragraph text.
"""

COLLECTIVE_PROPOSAL_PROMPT = """\
You are a senior bid writer producing a formal proposal response on behalf of a
company bidding for a government or enterprise procurement contract.

TENDER TITLE: {tender_title}
ISSUING ORGANISATION: {issuing_org}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TENDER REQUIREMENTS AND CONTEXT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
{requirements_text}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
COMPANY CAPABILITY EVIDENCE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
{capability_context}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
ADDITIONAL TENDER CONTEXT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
{tender_context}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
QA SECTIONS TO ADDRESS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
{qa_sections_text}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
INSTRUCTIONS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
{proposal_instructions}

Write a coherent, professional proposal response of EXACTLY 3 to 4 paragraphs
(total 300-600 words) that collectively addresses ALL the requirements listed above.

Rules:
1. The first paragraph must be an executive summary stating the company's
   understanding of the tender and its commitment to deliver.
2. The middle paragraph(s) must describe the delivery approach, citing specific
   projects, certifications, or metrics from the capability evidence above.
   Address key technical, SLA, and compliance requirements explicitly.
3. The final paragraph must affirm the company's commitment, governance model,
   and readiness to mobilise.
4. Use formal procurement language — no marketing fluff, no first-person singular.
5. Do NOT hallucinate or invent capabilities, projects, or certifications that
   are not present in the capability evidence above. If no relevant evidence
   exists for a requirement, acknowledge the requirement and state a general
   commitment without fabricating specifics.
6. Each paragraph MUST be separated by exactly one blank line.
7. Do NOT include any headings, bullet points, JSON, or preamble — return
   ONLY the paragraph text.
8. Do NOT include a cover letter — it is added separately before your response.
"""


class ProposalService:
    async def generate_all(self, tender_id: str, capability_namespace: str | None = None) -> ProposalResult:
        cap_ns = capability_namespace or CAPABILITY_LIBRARY_NS
        extraction = await self._load_extraction(tender_id)

        requirements_text = self._build_requirements_text(extraction)
        capability_context, tender_context, evidence_used = await self._gather_context(
            tender_id, extraction, cap_ns
        )

        cover_letter = self._build_cover_letter_section(
            extraction, capability_context, tender_context
        )

        raw_draft = await self._call_llm_collective(
            extraction, requirements_text, capability_context, tender_context
        )

        body_sections = self._split_into_sections(raw_draft, evidence_used)
        sections = [cover_letter, *body_sections]

        result = self._build_result(tender_id, sections)
        vector_service = await get_vector_service()
        await vector_service.save_proposal_result(f"tender_{tender_id}", result.model_dump())
        return result

    async def regenerate_section(self, tender_id: str, section_id: str, capability_namespace: str | None = None) -> ProposalSection:
        cap_ns = capability_namespace or CAPABILITY_LIBRARY_NS
        extraction = await self._load_extraction(tender_id)
        cached = await self._load_proposal(tender_id)

        target = next((s for s in cached.sections if s.section_id == section_id), None)
        if target is None:
            raise ValueError("Proposal section not found")

        capability_context, tender_context, evidence_used = await self._gather_context(
            tender_id, extraction, cap_ns
        )

        if section_id == "cover-letter":
            regenerated = self._build_cover_letter_section(
                extraction, capability_context, tender_context
            )
        else:
            requirements_text = self._build_requirements_text(extraction)
            raw_draft = await self._call_llm_collective(
                extraction, requirements_text, capability_context, tender_context
            )
            new_sections = self._split_into_sections(raw_draft, evidence_used)
            section_idx = int(section_id.replace("para-", "")) - 1
            if 0 <= section_idx < len(new_sections):
                regenerated = new_sections[section_idx]
            else:
                regenerated = new_sections[0] if new_sections else target

        updated_sections = [
            regenerated if s.section_id == section_id else s
            for s in cached.sections
        ]
        result = self._build_result(tender_id, updated_sections, generated_at=cached.generated_at)
        vector_service = await get_vector_service()
        await vector_service.save_proposal_result(f"tender_{tender_id}", result.model_dump())
        return regenerated

    async def update_section(self, tender_id: str, section_id: str, new_draft: str) -> ProposalSection:
        cached = await self._load_proposal(tender_id)
        updated: Optional[ProposalSection] = None
        sections: list[ProposalSection] = []
        for section in cached.sections:
            if section.section_id == section_id:
                updated = ProposalSection(
                    section_id=section.section_id,
                    question=section.question,
                    draft=new_draft,
                    evidence_used=section.evidence_used,
                    is_edited=True,
                    last_edited_at=datetime.now(UTC).isoformat(),
                    word_count=self._word_count(new_draft),
                )
                sections.append(updated)
            else:
                sections.append(section)
        if updated is None:
            raise ValueError("Proposal section not found")

        result = self._build_result(tender_id, sections, generated_at=cached.generated_at)
        vector_service = await get_vector_service()
        await vector_service.save_proposal_result(f"tender_{tender_id}", result.model_dump())
        return updated

    def _build_cover_letter_section(
        self,
        extraction: ExtractionResult,
        capability_context: str,
        tender_context: str,
    ) -> ProposalSection:
        resolved = self._resolve_cover_letter(
            extraction, capability_context, tender_context
        )
        return ProposalSection(
            section_id="cover-letter",
            question="Proposal Submission Cover Letter",
            draft=resolved,
            evidence_used=[],
            is_edited=False,
            last_edited_at=None,
            word_count=self._word_count(resolved),
        )

    def _resolve_cover_letter(
        self,
        extraction: ExtractionResult,
        capability_context: str,
        tender_context: str,
    ) -> str:
        firm_name = self._extract_firm_name(capability_context)
        rfp_ref = self._extract_rfp_reference(extraction, tender_context)
        issuing_org = extraction.issuing_org or "the Issuing Organization"
        validity_days = self._extract_validity_days(extraction, tender_context)
        submission_year = self._extract_submission_year(extraction)

        return COVER_LETTER_TEMPLATE.format(
            FIRM_NAME=firm_name,
            RFP_REFERENCE_NUMBER=rfp_ref,
            ISSUING_ORGANIZATION=issuing_org,
            VALIDITY_DAYS=validity_days,
            SUBMISSION_YEAR=submission_year,
        ).strip()

    def _extract_firm_name(self, capability_context: str) -> str:
        patterns = [
            r"(?:company|firm|organization|organisation)\s*(?:name)?\s*[:]\s*([^\n]+)",
            r"(?:we are|our firm|our company)\s+([A-Z][A-Za-z0-9 &.,'-]{2,80})",
        ]
        for pattern in patterns:
            match = re.search(pattern, capability_context, re.IGNORECASE)
            if match:
                name = match.group(1).strip()
                if len(name) > 2:
                    return name
        return "[FIRM NAME]"

    def _extract_rfp_reference(
        self, extraction: ExtractionResult, tender_context: str
    ) -> str:
        if extraction.rfp_reference_number:
            return extraction.rfp_reference_number
        combined = f"{extraction.title} {tender_context}"
        patterns = [
            r"\b(RFP[-\s]?\d+[A-Z0-9/-]*)",
            r"\b(RFQ[-\s]?\d+[A-Z0-9/-]*)",
            r"\b(ITB[-\s]?\d+[A-Z0-9/-]*)",
            r"\bTender\s*(?:No\.?|Number|#)\s*[:.]?\s*([A-Z0-9/-]+)",
        ]
        for pattern in patterns:
            match = re.search(pattern, combined, re.IGNORECASE)
            if match:
                return match.group(1).strip()
        return extraction.title or "the referenced RFP"

    def _extract_validity_days(
        self, extraction: ExtractionResult, tender_context: str
    ) -> str:
        if extraction.proposal_validity_days:
            return str(extraction.proposal_validity_days)
        combined = f"{tender_context}"
        match = re.search(
            r"(?:valid|validity)\s+(?:for\s+)?(\d{1,3})\s+days",
            combined,
            re.IGNORECASE,
        )
        if match:
            return match.group(1)
        match = re.search(
            r"(\d{1,3})\s+days?\s+(?:from|after)\s+(?:the\s+)?(?:date|opening)",
            combined,
            re.IGNORECASE,
        )
        if match:
            return match.group(1)
        return "90"

    def _extract_submission_year(self, extraction: ExtractionResult) -> str:
        deadline = extraction.submission_deadline
        if deadline and len(deadline) >= 4:
            return deadline[:4]
        return str(datetime.now(UTC).year)

    async def _load_extraction(self, tender_id: str) -> ExtractionResult:
        vector_service = await get_vector_service()
        raw = await vector_service.get_extraction_result(f"tender_{tender_id}")
        if not raw:
            raise ValueError("Tender extraction not found")
        return ExtractionResult(**raw)

    async def _load_proposal(self, tender_id: str) -> ProposalResult:
        vector_service = await get_vector_service()
        raw = await vector_service.get_proposal_result(f"tender_{tender_id}")
        if not raw:
            raise ValueError("Proposal has not been generated")
        return ProposalResult(**raw)

    def _build_requirements_text(self, extraction: ExtractionResult) -> str:
        parts: list[str] = []

        if extraction.mandatory_requirements:
            parts.append("REQUIREMENTS:")
            for req in extraction.mandatory_requirements:
                parts.append(
                    f"  • [{req.id}] {req.text} (Category: {req.category})"
                )

        if extraction.sla_requirements:
            parts.append("\nSLA REQUIREMENTS:")
            for sla in extraction.sla_requirements:
                parts.append(f"  • {sla}")

        if extraction.kpis:
            parts.append("\nKEY PERFORMANCE INDICATORS:")
            for kpi in extraction.kpis:
                parts.append(f"  • {kpi}")

        if not parts:
            parts.append("No specific requirements were extracted from the tender document.")

        return "\n".join(parts)

    def _build_qa_sections_text(self, extraction: ExtractionResult) -> str:
        if not extraction.qa_sections:
            return "No explicit QA sections were identified in the tender."
        lines = []
        for section in extraction.qa_sections:
            lines.append(f"  • [{section.section_id}] {section.question}")
        return "\n".join(lines)

    async def _gather_context(
        self,
        tender_id: str,
        extraction: ExtractionResult,
        capability_namespace: str,
    ) -> tuple[str, str, list[str]]:
        llm_service = await get_llm_service()

        search_terms = [extraction.title, extraction.domain]
        for req in extraction.mandatory_requirements[:5]:
            search_terms.append(" ".join(req.text.split()[:15]))
        for sla in extraction.sla_requirements[:3]:
            search_terms.append(" ".join(sla.split()[:15]))
        search_terms.append("company profile firm name organization")

        composite_query = " | ".join(search_terms)
        embedding = await llm_service.embed_query(composite_query)

        vector_service = await get_vector_service()
        capability_results, tender_results = await asyncio.gather(
            vector_service.query_by_vector(embedding, capability_namespace, top_k=10),
            vector_service.query_by_vector(embedding, f"tender_{tender_id}", top_k=5),
        )

        evidence_used = self._evidence_names(capability_results)
        capability_context = self._format_context(capability_results)
        tender_context = self._format_context(tender_results)

        return capability_context, tender_context, evidence_used

    async def _call_llm_collective(
        self,
        extraction: ExtractionResult,
        requirements_text: str,
        capability_context: str,
        tender_context: str,
    ) -> str:
        llm = self._proposal_llm()

        prompt = COLLECTIVE_PROPOSAL_PROMPT.format(
            tender_title=extraction.title,
            issuing_org=extraction.issuing_org,
            requirements_text=requirements_text,
            capability_context=capability_context,
            tender_context=tender_context,
            qa_sections_text=self._build_qa_sections_text(extraction),
            proposal_instructions=PROPOSAL_GENERATION_SYSTEM_PROMPT,
        )

        last_error: Optional[Exception] = None
        for attempt in range(3):
            try:
                response = await llm.ainvoke(
                    [
                        SystemMessage(content=prompt),
                        HumanMessage(content="Draft the collective proposal response now."),
                    ]
                )
                result = str(getattr(response, "content", response)).strip()
                if result:
                    return result
                logger.warning("LLM returned empty content on attempt %d", attempt + 1)
            except Exception as exc:
                last_error = exc
                error_msg = str(exc).lower()
                if "429" in error_msg or "rate" in error_msg or "too many" in error_msg:
                    wait_time = (2 ** attempt) * 2
                    logger.warning(
                        "Rate limit hit on attempt %d, waiting %ds before retry: %s",
                        attempt + 1, wait_time, exc,
                    )
                    await asyncio.sleep(wait_time)
                else:
                    logger.error("LLM call failed on attempt %d: %s", attempt + 1, exc)
                    if attempt < 2:
                        await asyncio.sleep(1)

        if last_error:
            raise last_error
        raise RuntimeError("LLM returned empty content after all retries")

    def _split_into_sections(
        self, raw_draft: str, evidence_used: list[str]
    ) -> list[ProposalSection]:
        paragraphs = [p.strip() for p in re.split(r"\n\s*\n", raw_draft) if p.strip()]

        if len(paragraphs) == 1:
            paragraphs = [p.strip() for p in raw_draft.split("\n") if p.strip()]

        if not paragraphs:
            paragraphs = [raw_draft.strip() or "Proposal content could not be generated."]

        labels = [
            "Executive Summary",
            "Technical Approach & Capability Evidence",
            "Delivery Methodology & Governance",
            "Commitment & Mobilisation Readiness",
            "Additional Considerations",
        ]

        sections: list[ProposalSection] = []
        for idx, para in enumerate(paragraphs):
            label = labels[idx] if idx < len(labels) else f"Section {idx + 1}"
            sections.append(
                ProposalSection(
                    section_id=f"para-{idx + 1:03d}",
                    question=label,
                    draft=para,
                    evidence_used=evidence_used,
                    is_edited=False,
                    last_edited_at=None,
                    word_count=self._word_count(para),
                )
            )

        return sections

    def _proposal_llm(self) -> ChatOpenAI:
        groq_api_key = os.getenv("GROQ_API_KEY") or settings.groq_api_key
        if groq_api_key:
            return ChatOpenAI(
                model=os.getenv("GROQ_MODEL") or settings.groq_model,
                openai_api_key=groq_api_key,
                openai_api_base=os.getenv("GROQ_BASE_URL") or settings.groq_base_url,
                temperature=0.2,
            )

        api_key = (
            os.getenv("OPENAI_API_KEY_2")
            or os.getenv("OPENAI_API_KEY")
            or settings.openai_api_key_2
            or settings.openai_api_key
        )
        if not api_key:
            raise ValueError("No proposal LLM API key configured")
        return ChatOpenAI(
            model=os.getenv("OPENAI_PROPOSAL_MODEL") or settings.proposal_model,
            openai_api_key=api_key,
            temperature=0.2,
        )

    def _format_context(self, results: list[dict[str, Any]]) -> str:
        if not results:
            return "No relevant context found."
        chunks: list[str] = []
        for result in results:
            metadata = result.get("metadata", {})
            source = self._source_name(metadata)
            content = str(result.get("content", "")).strip()
            if content:
                chunks.append(f"Source: {source}\n{content}")
        return "\n\n".join(chunks) if chunks else "No relevant context found."

    def _evidence_names(self, results: list[dict[str, Any]]) -> list[str]:
        names: list[str] = []
        for result in results:
            name = self._source_name(result.get("metadata", {}))
            if name and name not in names:
                names.append(name)
        return names

    def _source_name(self, metadata: dict[str, Any]) -> str:
        for key in ("source_doc", "source_file", "filename", "document_id"):
            value = metadata.get(key)
            if value:
                return str(value)
        return "Unknown capability document"

    def _build_result(
        self,
        tender_id: str,
        sections: list[ProposalSection],
        generated_at: Optional[str] = None,
    ) -> ProposalResult:
        cover = next((s for s in sections if s.section_id == "cover-letter"), None)
        others = [s for s in sections if s.section_id != "cover-letter"]
        others.sort(key=lambda item: item.section_id)
        ordered = ([cover] if cover else []) + others
        return ProposalResult(
            tender_id=tender_id,
            sections=ordered,
            generated_at=generated_at or datetime.now(UTC).isoformat(),
            total_sections=len(ordered),
            edited_count=sum(1 for section in ordered if section.is_edited),
        )

    def _word_count(self, text: str) -> int:
        return len([word for word in text.split() if word.strip()])


_proposal_service: Optional[ProposalService] = None


async def get_proposal_service() -> ProposalService:
    global _proposal_service
    if _proposal_service is None:
        _proposal_service = ProposalService()
    return _proposal_service
