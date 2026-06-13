import json
import logging
import re
import asyncio
from typing import Any, Optional

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import ValidationError

from chatbot.models.api_models import ExtractionResult
from chatbot.core.config import settings
from chatbot.services.llm_service import get_llm_service
from chatbot.services.vector_service import get_vector_service

logger = logging.getLogger(__name__)

EXTRACTION_SYSTEM_PROMPT = """
You are a senior bid analyst helping a company WIN a tender by preparing a
compliance checklist. Your job is NOT to extract every requirement blindly —
your job is to extract ONLY the requirements that this specific company can
actually PASS and demonstrate through their portfolio.

COMPANY CAPABILITY PROFILE:
The bidding company has PROVEN experience in the following domains:
__CAPABILITY_DOMAINS__

═══════════════════════════════════════════════════
⚠  CRITICAL RULE — READ BEFORE EXTRACTING ANYTHING
═══════════════════════════════════════════════════
Only include a requirement in your output if the company has AT LEAST 70%
capability match against it based on the profile above.

A requirement QUALIFIES for inclusion if:
✅ It falls within one of the company's proven domains (exact or closely related)
✅ The company holds a relevant certification listed in the profile
✅ The requirement is general enough that the company's domain experience covers it
✅ It is a MANDATORY or SUBMISSION_PROCEDURAL requirement (include all of these
   regardless — they apply to every bidder equally and the company can comply)

A requirement must be EXCLUDED if:
❌ It demands highly specific technical sub-systems the company has NO evidence for
❌ It requires domain expertise completely absent from the company's profile
❌ It is so niche that the company's general portfolio cannot reasonably cover it

CAPABILITY KEYWORD RULE — MANDATORY FOR EVERY REQUIREMENT:
When writing the "text" field of a requirement, you MUST embed at least one
keyword from the company's capability domain profile. This ensures the compliance
matcher can link the requirement back to a matching capability record.

Examples:
- If the company has "Cybersecurity" experience and the tender asks for "security
  controls", write: "Vendor must implement security controls aligned with
  cybersecurity best practices, including network protection and access control."
- If the company has "ERP Implementation" experience and the tender asks for
  "system integration", write: "Vendor must deliver system integration covering
  ERP modules including financial management and HR management."
- If the company has "Cloud Infrastructure" experience and the tender asks for
  "uptime guarantees", write: "Vendor must guarantee cloud infrastructure uptime
  of 99.5% with disaster recovery and backup procedures in place."

COUNT RULE:
Extract between 15 and 30 requirements total.
Do NOT extract fewer than 15 — that is too few for a meaningful compliance check.
Do NOT extract more than 30 — quality and matchability matter more than quantity.
If you reach 30 matched requirements, STOP extracting.

STEPS:
1. Read the full document.
2. Identify ALL MANDATORY and SUBMISSION_PROCEDURAL requirements — include all.
3. For SCORED_TECHNICAL, IMPLICIT_EXPERTISE, and DELIVERABLE categories:
   - Only include if the company's domain profile covers it (≥70% match)
   - Rephrase the requirement text to use capability domain keywords
4. If you have fewer than 15 after filtering, include PARTIAL matches — requirements
   where the company has some related domain experience even if not an exact fit.
   Rephrase these so they use the closest matching capability keyword.
5. Stop at 30 requirements maximum.

REQUIREMENT CATEGORIES:
1. MANDATORY — disqualifies if not met (legal, eligibility, registration)
2. SCORED_TECHNICAL — technical capability with scoring weight
3. IMPLICIT_EXPERTISE — preferred experience, domain familiarity
4. SUBMISSION_PROCEDURAL — format, deadline, language, submission method
5. DELIVERABLE — specific outputs the contract requires

For EACH requirement output this exact JSON object:
{
  "id": "req-XXX",
  "text": "clear statement MUST include at least one company capability keyword",
  "category": "MANDATORY|SCORED_TECHNICAL|IMPLICIT_EXPERTISE|SUBMISSION_PROCEDURAL|DELIVERABLE",
  "source_section": "section name or clause number where found",
  "inference_type": "explicit|implicit",
  "weight": null or numeric if scoring weight is mentioned,
  "disqualifying": true or false
}

FEW-SHOT EXAMPLES (showing capability keyword embedding):

Example 1 — MANDATORY (include as-is):
{
  "id": "req-001",
  "text": "Bidder must not be blacklisted in Pakistan or any other jurisdiction",
  "category": "MANDATORY",
  "source_section": "Section 2 - Pre-qualification Criteria",
  "inference_type": "explicit",
  "weight": null,
  "disqualifying": true
}

Example 2 — SCORED_TECHNICAL with capability keyword embedded:
Company has: ERP Implementation, Cybersecurity
Tender text: "Vendor must have experience with enterprise software deployment"
{
  "id": "req-005",
  "text": "Vendor must have proven experience in enterprise software deployment,
           particularly ERP implementation and enterprise resource planning systems",
  "category": "SCORED_TECHNICAL",
  "source_section": "Section 3 - Technical Requirements",
  "inference_type": "explicit",
  "weight": null,
  "disqualifying": false
}

Example 3 — IMPLICIT_EXPERTISE excluded (no domain match):
Company has: ERP, Cybersecurity, Cloud
Tender text: "Vendor should have experience in marine biology research"
→ EXCLUDE — marine biology is not in the company's domain profile

FINAL CHECK before returning:
1. Count requirements — must be between 15 and 30.
2. Every SCORED_TECHNICAL and IMPLICIT_EXPERTISE requirement must contain
   at least one keyword from the company's capability domain list.
3. Remove any requirement that has NO keyword connection to the company's profile
   (except MANDATORY and SUBMISSION_PROCEDURAL).

Return a single JSON array, ordered: MANDATORY first, then SCORED_TECHNICAL,
then DELIVERABLE, then SUBMISSION_PROCEDURAL, then IMPLICIT_EXPERTISE.
"""

METADATA_EXTRACTION_PROMPT = """
You are a procurement document analyst. Extract tender metadata from the RFP/tender
text and return ONLY a valid JSON object — no markdown fences, no commentary.

{
  "title": "string — official name of the tender",
  "issuing_org": "string — name of the issuing organization",
  "submission_deadline": "YYYY-MM-DD or null",
  "budget_min": number or null,
  "budget_max": number or null,
  "currency": "string e.g. PKR, USD",
  "domain": "string e.g. IT Services, Construction, Healthcare",
  "rfp_reference_number": "string e.g. RFP-168 or null",
  "proposal_validity_days": number or null,
  "evaluation_criteria": [
    { "criterion": "string", "weight": number or null }
  ],
  "sla_requirements": ["string"],
  "qa_sections": [
    { "section_id": "sec-001", "question": "string" }
  ],
  "kpis": ["string"]
}

Rules:
- IDs for qa_sections must be sequential: sec-001, sec-002 …
- If a field cannot be determined, use null (not empty string).
- Budget figures must be numeric (strip currency symbols).
- rfp_reference_number: look for RFP-, RFQ-, ITB-, or tender reference codes.
- proposal_validity_days: days the proposal must remain valid, if stated.
"""

_CATEGORY_ORDER = [
    "MANDATORY",
    "SCORED_TECHNICAL",
    "DELIVERABLE",
    "SUBMISSION_PROCEDURAL",
    "IMPLICIT_EXPERTISE",
]

_SECTION_PRIORITIES: list[tuple[str, tuple[str, ...]]] = [
    (
        "requirements_eligibility",
        (
            "requirement",
            "requirements",
            "mandatory requirements",
            "eligibility",
            "pre-qualification",
            "pre-qual",
            "minimum qualification",
            "minimum qualifications",
            "vendor requirements",
        ),
    ),
    (
        "evaluation",
        (
            "evaluation criteria",
            "evaluation criterion",
            "scoring",
            "assessment criteria",
            "technical evaluation",
        ),
    ),
    (
        "tor_scope",
        (
            "terms of reference",
            "scope of work",
            "tor",
            "technical scope",
            "scope",
        ),
    ),
    (
        "instructions",
        (
            "instructions to bidders",
            "instructions to tenderers",
            "submission instructions",
            "bid submission",
        ),
    ),
    (
        "vendor_prose",
        (
            "vendor requirements",
            "bidder requirements",
            "consultant requirements",
            "minimum requirements for bidders",
        ),
    ),
    (
        "annexures",
        (
            "annexure",
            "annex",
            "appendix",
            "attachment",
            "form",
        ),
    ),
]

_CATEGORY_MAP = {
    "erp core": "SCORED_TECHNICAL",
    "finance": "MANDATORY",
    "financial": "MANDATORY",
    "hrms": "SCORED_TECHNICAL",
    "procurement": "SCORED_TECHNICAL",
    "cybersecurity": "SCORED_TECHNICAL",
    "security": "SCORED_TECHNICAL",
    "infrastructure": "SCORED_TECHNICAL",
    "technical": "SCORED_TECHNICAL",
    "training": "DELIVERABLE",
    "documentation": "DELIVERABLE",
    "legal": "MANDATORY",
    "compliance": "MANDATORY",
    "experience": "IMPLICIT_EXPERTISE",
}

_MANDATORY_MARKERS = {
    "yes",
    "y",
    "mandatory",
    "must",
    "required",
    "shall",
    "m",
}

_MIN_REQUIREMENTS = 15
_MAX_REQUIREMENTS = 30
_METADATA_MAX_CHARS = 16_000
_SECTION_LLM_MAX_CHARS = 24_000


class ExtractionParseError(Exception):
    """Raised when the LLM extraction response cannot be parsed after retry."""


class ExtractionService:
    async def extract(
        self,
        tender_id: str,
        tender_text: Optional[str] = None,
        capability_namespace: Optional[str] = None,
    ) -> ExtractionResult:
        namespace = f"tender_{tender_id}"
        vector_service = await get_vector_service()

        if not tender_text:
            chunks = await vector_service.get_namespace_chunks(
                namespace, limit=500
            )
            if not chunks:
                raise ValueError("No tender chunks found for extraction")
            tender_text = self._reconstruct_page_text(chunks)

        # Fetch the capability context to bias requirement extraction toward
        # domains the company can actually demonstrate in compliance checks.
        capability_context = await self._build_capability_context(
            vector_service, capability_namespace
        )

        pre_parsed_rows = self._parse_requirements_table(
            self._extract_requirements_section_text(tender_text)
        )

        metadata = await self._extract_metadata(tender_id, tender_text)
        section_chunks = self._split_text_by_priority(tender_text)
        all_requirements = await self._extract_requirements_from_chunks(
            tender_id, section_chunks, tender_text, capability_context=capability_context
        )

        if pre_parsed_rows:
            all_requirements = self._merge_pre_parsed_rows(all_requirements, pre_parsed_rows)

        all_requirements = self._deduplicate_requirements(all_requirements)

        # ── CAPABILITY KEYWORD ENRICHMENT (deterministic post-processing) ────────
        # The LLM prompt asks it to embed capability keywords, but it does not
        # always comply. This step guarantees every non-MANDATORY requirement
        # is anchored to at least one domain keyword from the company's profile
        # so that the vector-based compliance checker can reliably find a match.
        all_requirements = self._enrich_requirements_with_capability_keywords(
            all_requirements, capability_context
        )

        # Hard-cap at MAX to prevent the LLM over-generating across multiple chunks.
        # The prompt already instructs 15–30; this is a safety net.
        if len(all_requirements) > _MAX_REQUIREMENTS:
            logger.info(
                "Trimming %d requirements down to %d cap.",
                len(all_requirements),
                _MAX_REQUIREMENTS,
            )
            # Keep MANDATORY first, then the rest up to cap
            mandatory = [r for r in all_requirements if str(r.get("category", "")).upper() == "MANDATORY"]
            others = [r for r in all_requirements if str(r.get("category", "")).upper() != "MANDATORY"]
            all_requirements = (mandatory + others)[:_MAX_REQUIREMENTS]

        if len(all_requirements) < _MIN_REQUIREMENTS:
            logger.warning(
                "Only %d capability-matched requirements extracted (minimum is %d). "
                "Proceeding anyway — capability library may be sparse or tender is highly domain-specific.",
                len(all_requirements),
                _MIN_REQUIREMENTS,
            )

        all_requirements = self._sort_requirements(all_requirements)
        all_requirements = self._reindex_requirements(all_requirements)

        payload = {
            "tender_id": tender_id,
            **metadata,
            "mandatory_requirements": all_requirements,
            "status": "extracted",
            "extraction_error": None,
        }
        payload = self._normalize_payload(payload)
        extraction = ExtractionResult(**payload)
        await vector_service.save_extraction_result(namespace, extraction.model_dump())
        return extraction

    def _enrich_requirements_with_capability_keywords(
        self,
        requirements: list[dict[str, Any]],
        capability_context: str,
    ) -> list[dict[str, Any]]:
        """Deterministically append domain-specific capability keywords to each
        requirement's text so that the compliance matcher can reliably find a
        vector match, regardless of whether the extraction LLM followed the
        embedding instruction in the prompt.

        MANDATORY and SUBMISSION_PROCEDURAL requirements are left unchanged
        (they apply to all bidders and don't require capability evidence).
        For all other categories, we append a parenthetical capability anchor
        if the requirement text does not already contain a domain keyword.
        """
        from chatbot.services.vector_service import VectorStoreService

        # Build a fast lookup: word -> (domain_name, keyword_phrase)
        # from every keyword string in _DOMAIN_KEYWORDS
        domain_keyword_index: list[tuple[str, str, str]] = []
        for domain_name, keyword_str in VectorStoreService._DOMAIN_KEYWORDS.items():
            for raw_kw in keyword_str.split(","):
                kw = raw_kw.strip()
                if kw:
                    domain_keyword_index.append((domain_name, kw, kw.lower()))

        # Parse which domains are present in the capability context
        active_domains: list[str] = []
        for line in capability_context.splitlines():
            stripped = line.strip()
            if stripped.startswith("- "):
                domain_part = stripped[2:].split(" (e.g.")[0].strip()
                if domain_part in VectorStoreService._DOMAIN_KEYWORDS:
                    active_domains.append(domain_part)

        # Fallback: if we couldn't parse active domains, use all known domains
        if not active_domains:
            active_domains = list(VectorStoreService._DOMAIN_KEYWORDS.keys())

        skip_categories = {"MANDATORY", "SUBMISSION_PROCEDURAL"}

        def _has_keyword(text_lower: str) -> tuple[bool, str]:
            """Return (already_has_keyword, best_domain_name)."""
            for domain_name, kw, kw_lower in domain_keyword_index:
                if domain_name not in active_domains:
                    continue
                if kw_lower in text_lower:
                    return True, domain_name
            return False, ""

        def _best_anchor_for_domain(domain_name: str) -> str:
            """Return the first 2 significant keywords from the domain's keyword string."""
            kws = VectorStoreService._DOMAIN_KEYWORDS.get(domain_name, "")
            tokens = [k.strip() for k in kws.split(",") if k.strip()]
            # Pick up to 2 short, meaningful keywords
            picks = [t for t in tokens if len(t) < 40][:2]
            return ", ".join(picks) if picks else domain_name

        enriched: list[dict[str, Any]] = []
        for req in requirements:
            category = str(req.get("category") or "").upper()
            if category in skip_categories:
                enriched.append(req)
                continue

            text = req.get("text", "")
            text_lower = text.lower()
            already_has, _ = _has_keyword(text_lower)

            if not already_has and active_domains:
                # Append the first active domain's anchor keywords
                anchor = _best_anchor_for_domain(active_domains[0])
                req = dict(req)  # copy before mutating
                req["text"] = f"{text} (relevant to: {anchor})"

            enriched.append(req)

        logger.info(
            "Capability keyword enrichment applied to %d requirements (%d skipped as MANDATORY/PROCEDURAL).",
            sum(1 for r in requirements if str(r.get("category", "")).upper() not in skip_categories),
            sum(1 for r in requirements if str(r.get("category", "")).upper() in skip_categories),
        )
        return enriched

    async def _build_capability_context(self, vector_service: Any, capability_namespace: Optional[str]) -> str:
        """Fetch the top capability documents and build a domain summary string for the extraction prompt."""
        if not capability_namespace:
            return "(No capability library provided — extract all requirements as found.)"
        try:
            # Query with a broad sentinel vector to get a representative sample
            # of capability records and collect unique domains + project summaries.
            from chatbot.services.vector_service import VectorStoreService
            sentinel = VectorStoreService._sentinel_vector()
            matches = await vector_service.query_by_vector(
                sentinel,
                namespace=capability_namespace,
                top_k=50,
            )
            if not matches:
                return "(Capability library is empty — extract all requirements as found.)"

            domains: dict[str, list[str]] = {}  # domain -> list of summaries
            certifications: set[str] = set()
            for match in matches:
                metadata = match.get("metadata", {})
                content = match.get("content", "")
                domain = str(metadata.get("domain") or "").strip()
                cert = str(metadata.get("certification") or "").strip()
                # Parse summary from the enriched capability content
                summary = ""
                for line in content.split("\n"):
                    if line.startswith("Summary:"):
                        summary = line.replace("Summary:", "").strip()
                        break
                if domain:
                    domains.setdefault(domain, [])
                    if summary and summary not in domains[domain]:
                        domains[domain].append(summary)
                if cert and cert not in {"N/A", "", "None"}:
                    certifications.add(cert)

            if not domains:
                return "(Capability library returned no domain data — extract all requirements as found.)"

            lines = ["Domains the company has proven experience in:"]
            for domain, summaries in domains.items():
                # Include up to 2 representative project summaries per domain
                sample = "; ".join(summaries[:2]) if summaries else ""
                line = f"  - {domain}"
                if sample:
                    line += f" (e.g. {sample})"
                lines.append(line)

            if certifications:
                lines.append(f"\nHeld certifications: {', '.join(sorted(certifications))}")

            lines.append(
                "\nWhen interpreting ambiguous requirements from the tender, frame them"
                " using the vocabulary and scope of the domains listed above."
            )
            context = "\n".join(lines)
            logger.info(
                "Built capability context with %d domains and %d certifications for extraction.",
                len(domains),
                len(certifications),
            )
            return context
        except Exception as exc:
            logger.warning("Failed to build capability context: %s", exc)
            return "(Capability context unavailable — extract all requirements as found.)"

    def _truncate_text(self, text: str, max_chars: int) -> str:
        if len(text) <= max_chars:
            return text
        return text[:max_chars]

    def _text_for_metadata(self, tender_text: str) -> str:
        if len(tender_text) <= _METADATA_MAX_CHARS:
            return tender_text
        return tender_text[:_METADATA_MAX_CHARS]

    def _extract_requirements_section_text(self, text: str) -> str:
        """Return the most requirements-dense section for table parsing and sweeps."""
        priority_keywords = (
            "technical requirements",
            "mandatory requirements",
            "compliance matrix",
            "vendor requirements",
            "bidder requirements",
        )
        fallback_keywords = (
            "requirement",
            "requirements",
            "minimum qualification",
            "minimum qualifications",
        )
        exclude_keywords = (
            "background",
            "introduction",
            "evaluation criteria",
            "evaluation criterion",
            "instructions to bidders",
            "submission instructions",
            "terms of reference",
            "scope of work",
            "annexure",
            "appendix",
            "eligibility",
            "pre-qualification",
            "pre-qual",
        )
        section_heading = re.compile(
            r"^\s*(?:section\s+)?(?:\d+(?:\.\d+)*[\).:-]?\s+)?"
            r"[A-Za-z][A-Za-z0-9 /&(),:'\\-]{2,80}\s*$"
        )
        requirement_row = re.compile(r"^[A-Z]{2,5}-\d{2,3}\b")

        lines = text.splitlines()
        for index, line in enumerate(lines):
            line_lower = line.lower()
            if any(term in line_lower for term in exclude_keywords):
                continue
            if not any(term in line_lower for term in (*priority_keywords, *fallback_keywords)):
                continue
            if requirement_row.match(line.strip()):
                continue

            collected = [line]
            for next_line in lines[index + 1 :]:
                stripped = next_line.strip()
                if not stripped:
                    collected.append(next_line)
                    continue
                if requirement_row.match(stripped):
                    collected.append(next_line)
                    continue
                next_lower = stripped.lower()
                if section_heading.match(next_line) and any(
                    term in next_lower for term in exclude_keywords
                ):
                    break
                if section_heading.match(next_line):
                    break
                collected.append(next_line)

            return "\n".join(collected).strip()

        return text

    def _reconstruct_page_text(self, chunks: list[dict]) -> str:
        pages: dict[int, list[str]] = {}
        ungrouped: list[str] = []
        for chunk in chunks:
            pg = chunk.get("metadata", {}).get("page")
            if pg is not None:
                pages.setdefault(int(pg), []).append(chunk["text"])
            else:
                ungrouped.append(chunk["text"])

        parts: list[str] = []
        for pg in sorted(pages.keys()):
            parts.append(" ".join(pages[pg]))
        parts.extend(ungrouped)
        return "\n\n".join(parts)

    def _split_text_by_priority(self, text: str) -> list[dict[str, str]]:
        heading_pattern = re.compile(
            r"(?m)^\s*(?:section\s+)?(?:\d+(?:\.\d+)*[\).:-]?\s+)?"
            r"([A-Za-z][A-Za-z0-9 /&(),:'\\-]{3,100})\s*$"
        )
        headings = list(heading_pattern.finditer(text))
        if not headings:
            return [{"label": "full_document", "text": text}]

        sections: list[tuple[str, str, str]] = []
        for idx, heading in enumerate(headings):
            title = " ".join(heading.group(1).strip().split())
            start = heading.start()
            end = headings[idx + 1].start() if idx + 1 < len(headings) else len(text)
            section_text = text[start:end].strip()
            if section_text:
                sections.append((title, title.lower(), section_text))

        priority_chunks: list[dict[str, str]] = []
        assigned: set[int] = set()

        for priority_name, include_terms in _SECTION_PRIORITIES:
            matched_texts: list[str] = []
            for idx, (title, title_lower, section_text) in enumerate(sections):
                if idx in assigned:
                    continue
                if any(term in title_lower for term in include_terms):
                    matched_texts.append(section_text)
                    assigned.add(idx)
            if matched_texts:
                priority_chunks.append({
                    "label": priority_name,
                    "text": "\n\n".join(matched_texts),
                })

        remaining = [
            section_text for idx, (_, _, section_text) in enumerate(sections) if idx not in assigned
        ]
        if remaining:
            priority_chunks.append({
                "label": "remaining_sections",
                "text": "\n\n".join(remaining),
            })

        if not priority_chunks:
            priority_chunks.append({"label": "full_document", "text": text})

        return priority_chunks

    async def _extract_metadata(self, tender_id: str, tender_text: str) -> dict[str, Any]:
        last_error: Optional[Exception] = None
        for attempt in range(2):
            try:
                raw = await self._call_metadata_llm(tender_id, tender_text, retry=attempt > 0)
                payload = self._parse_json_object(raw)
                return self._normalize_metadata(payload)
            except (json.JSONDecodeError, ValidationError, TypeError, ValueError) as exc:
                last_error = exc
                logger.warning("Metadata extraction attempt %s failed: %s", attempt + 1, exc)
        raise ExtractionParseError("Metadata extraction failed") from last_error

    async def _extract_requirements_from_chunks(
        self,
        tender_id: str,
        section_chunks: list[dict[str, str]],
        tender_text: str,
        capability_context: str = "",
    ) -> list[dict[str, Any]]:
        semaphore = asyncio.Semaphore(max(1, settings.max_workers))

        async def extract_one(chunk: dict[str, str]) -> list[dict[str, Any]]:
            label = chunk["label"]
            text = chunk["text"]
            if not text.strip():
                return []
            async with semaphore:
                try:
                    return await self._extract_requirements_from_text(
                        tender_id,
                        self._truncate_text(text, _SECTION_LLM_MAX_CHARS),
                        label=label,
                        capability_context=capability_context,
                    )
                except ExtractionParseError:
                    logger.warning("Requirements extraction failed for section: %s", label)
                    return []

        results = await asyncio.gather(*(extract_one(chunk) for chunk in section_chunks))
        return [req for section in results for req in section]

    async def _extract_requirements_from_text(
        self, tender_id: str, text: str, label: str, capability_context: str = ""
    ) -> list[dict[str, Any]]:
        last_error: Optional[Exception] = None
        for attempt in range(2):
            try:
                raw = await self._call_requirements_llm(
                    tender_id, text, label, retry=attempt > 0,
                    capability_context=capability_context,
                )
                return self._parse_json_array(raw)
            except (json.JSONDecodeError, TypeError, ValueError) as exc:
                last_error = exc
                logger.warning(
                    "Requirements parse attempt %s failed for %s: %s",
                    attempt + 1,
                    label,
                    exc,
                )
        raise ExtractionParseError(
            f"Requirements extraction failed for section: {label}"
        ) from last_error

    async def _call_metadata_llm(
        self, tender_id: str, tender_text: str, retry: bool
    ) -> str:
        llm_service = await get_llm_service()
        llm = await llm_service.llm_pool.get_llm()
        retry_instruction = (
            "\nYour previous response was malformed. Return only valid JSON matching the schema."
            if retry
            else ""
        )
        response = await llm.ainvoke(
            [
                SystemMessage(content=METADATA_EXTRACTION_PROMPT + retry_instruction),
                HumanMessage(
                    content=(
                        f"tender_id: {tender_id}\n\n"
                        f"Tender/RFP text:\n{self._text_for_metadata(tender_text)}"
                    )
                ),
            ]
        )
        return str(getattr(response, "content", response))

    async def _call_requirements_llm(
        self,
        tender_id: str,
        section_text: str,
        label: str,
        retry: bool,
        capability_context: str = "",
    ) -> str:
        llm_service = await get_llm_service()
        llm = await llm_service.llm_pool.get_llm()
        retry_instruction = (
            "\nYour previous response was malformed. Return only a valid JSON array."
            if retry
            else ""
        )
        # Inject the capability context into the prompt by replacing the placeholder
        cap_block = capability_context or "(No capability library provided — extract all requirements as found.)"
        prompt = EXTRACTION_SYSTEM_PROMPT.replace("__CAPABILITY_DOMAINS__", cap_block)
        response = await llm.ainvoke(
            [
                SystemMessage(content=prompt + retry_instruction),
                HumanMessage(
                    content=(
                        f"tender_id: {tender_id}\n"
                        f"Section priority group: {label}\n\n"
                        f"Document section text:\n{section_text}"
                    )
                ),
            ]
        )
        return str(getattr(response, "content", response))

    def _parse_requirements_table(self, text: str) -> list[dict]:
        pattern = re.compile(
            r'^([A-Z]{2,5}-\d{2,3})\s+'
            r'(.+?)\s+'
            r'(ERP Core|Finance|Financial|HRMS|Procurement|Cybersecurity|Security|'
            r'Infrastructure|Technical|Training|Documentation|Legal|Compliance|'
            r'Experience|Other)\s+'
            r'(Yes|No|Y|N|Mandatory|Required|Must|Shall|M|Optional|Desirable)\b',
            re.MULTILINE | re.IGNORECASE,
        )
        rows: list[dict] = []
        for match in pattern.finditer(text):
            req_id, desc, category, mandatory = match.groups()
            mandatory_value = mandatory.strip().lower()
            if mandatory_value not in _MANDATORY_MARKERS:
                continue
            rows.append({
                "id": req_id.strip(),
                "text": re.sub(r'\s+', ' ', desc).strip(),
                "category": _CATEGORY_MAP.get(category.strip().lower(), "SCORED_TECHNICAL"),
                "mandatory": mandatory.strip(),
            })
        if rows:
            logger.info("Pre-parser found %d structured requirement rows in table.", len(rows))
        return rows

    def _merge_pre_parsed_rows(
        self, requirements: list[dict[str, Any]], pre_parsed_rows: list[dict]
    ) -> list[dict[str, Any]]:
        existing_texts = {req.get("text", "").lower() for req in requirements}
        existing_ids: set[str] = set()
        for req in requirements:
            words = req.get("text", "").split()
            if words and re.match(r'^[A-Z]{2,5}-\d{2,3}$', words[0]):
                existing_ids.add(words[0].upper())

        merged = list(requirements)
        added = 0
        for row in pre_parsed_rows:
            row_id = row["id"].upper()
            row_text = row["text"]
            if row_id in existing_ids or row_text.lower() in existing_texts:
                continue
            if any(row_text.lower() in ex for ex in existing_texts):
                continue
            merged.append({
                "id": row_id,
                "text": row_text,
                "category": row["category"],
                "source_section": "Compliance matrix table",
                "inference_type": "explicit",
                "weight": None,
                "disqualifying": True,
            })
            added += 1

        if added:
            logger.info("Merged %d pre-parsed rows that LLM missed.", added)
        return merged

    def _deduplicate_requirements(self, requirements: list[dict[str, Any]]) -> list[dict[str, Any]]:
        seen: set[str] = set()
        unique: list[dict[str, Any]] = []
        for req in requirements:
            text = re.sub(r"\s+", " ", str(req.get("text") or "")).strip()
            if not text:
                continue
            key = text.lower()
            if key in seen:
                continue
            seen.add(key)
            req["text"] = text
            unique.append(req)
        return unique

    def _sort_requirements(self, requirements: list[dict[str, Any]]) -> list[dict[str, Any]]:
        def sort_key(req: dict[str, Any]) -> tuple[int, str]:
            category = str(req.get("category") or "").upper()
            try:
                order = _CATEGORY_ORDER.index(category)
            except ValueError:
                order = len(_CATEGORY_ORDER)
            return order, req.get("text", "")

        return sorted(requirements, key=sort_key)

    def _reindex_requirements(self, requirements: list[dict[str, Any]]) -> list[dict[str, Any]]:
        normalized: list[dict[str, Any]] = []
        for idx, req in enumerate(requirements, start=1):
            normalized.append(self._normalize_requirement_item(req, idx))
        return normalized

    def _normalize_requirement_item(self, req: dict[str, Any], index: int) -> dict[str, Any]:
        category = str(req.get("category") or "MANDATORY").strip().upper()
        if category not in _CATEGORY_ORDER:
            category = _CATEGORY_MAP.get(category.lower(), "MANDATORY")

        weight = req.get("weight")
        if weight is not None:
            weight = self._parse_number(weight)

        inference_type = str(req.get("inference_type") or "explicit").strip().lower()
        if inference_type not in {"explicit", "implicit"}:
            inference_type = "explicit"

        disqualifying = req.get("disqualifying")
        if disqualifying is None:
            disqualifying = category == "MANDATORY"
        else:
            disqualifying = bool(disqualifying)

        return {
            "id": f"req-{index:03d}",
            "text": req.get("text", ""),
            "category": category,
            "source_section": req.get("source_section") or None,
            "inference_type": inference_type,
            "weight": weight,
            "disqualifying": disqualifying,
        }

    def _normalize_metadata(self, payload: dict[str, Any]) -> dict[str, Any]:
        payload["title"] = payload.get("title") or "Untitled Tender"
        payload["issuing_org"] = payload.get("issuing_org") or "Unknown"
        payload["domain"] = payload.get("domain") or "Other"
        for key in ["evaluation_criteria", "sla_requirements", "qa_sections", "kpis"]:
            if payload.get(key) is None:
                payload[key] = []
        deadline = payload.get("submission_deadline")
        if isinstance(deadline, str) and deadline and len(deadline) != 10:
            payload["submission_deadline"] = None
        for money_key in ("budget_min", "budget_max"):
            payload[money_key] = self._parse_number(payload.get(money_key))
        validity = payload.get("proposal_validity_days")
        if validity is not None:
            payload["proposal_validity_days"] = int(self._parse_number(validity) or 90)
        return payload

    def _normalize_payload(self, payload: dict[str, Any]) -> dict[str, Any]:
        payload["title"] = payload.get("title") or "Untitled Tender"
        payload["issuing_org"] = payload.get("issuing_org") or "Unknown"
        payload["domain"] = payload.get("domain") or "Other"
        for key in [
            "mandatory_requirements",
            "evaluation_criteria",
            "sla_requirements",
            "qa_sections",
            "kpis",
        ]:
            if payload.get(key) is None:
                payload[key] = []
        deadline = payload.get("submission_deadline")
        if isinstance(deadline, str) and deadline and len(deadline) != 10:
            payload["submission_deadline"] = None
        for money_key in ("budget_min", "budget_max"):
            payload[money_key] = self._parse_number(payload.get(money_key))
        return payload

    def _parse_json_object(self, raw: str) -> dict[str, Any]:
        text = self._strip_markdown_fence(raw)
        data = json.loads(text)
        if not isinstance(data, dict):
            raise TypeError("Extraction response was not a JSON object")
        return data

    def _parse_json_array(self, raw: str) -> list[dict[str, Any]]:
        text = self._strip_markdown_fence(raw)
        data = json.loads(text)
        if isinstance(data, dict) and "mandatory_requirements" in data:
            data = data["mandatory_requirements"]
        if not isinstance(data, list):
            raise TypeError("Requirements response was not a JSON array")
        return [item for item in data if isinstance(item, dict)]

    def _strip_markdown_fence(self, raw: str) -> str:
        text = raw.strip()
        if text.startswith("```"):
            text = text.strip("`")
            if text.startswith("json"):
                text = text[4:].strip()
        return text

    def _parse_number(self, value: Any) -> Optional[float]:
        if value is None or isinstance(value, (int, float)):
            return value
        text = str(value).replace(",", "")
        match = re.search(r"-?\d+(?:\.\d+)?", text)
        return float(match.group(0)) if match else None


_extraction_service: Optional[ExtractionService] = None


async def get_extraction_service() -> ExtractionService:
    global _extraction_service
    if _extraction_service is None:
        _extraction_service = ExtractionService()
    return _extraction_service
