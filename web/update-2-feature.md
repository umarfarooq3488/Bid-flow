Make two updates to the BidFlow backend:

═══════════════════════════════════════
UPDATE 1: extraction_service.py
═══════════════════════════════════════

Update EXTRACTION_SYSTEM_PROMPT to this:

"""
You are a senior bid compliance analyst. Your job is to extract ALL requirements 
from tender/RFP documents for compliance checking.

STEP 1 — CHECK FOR EXPLICIT REQUIREMENTS SECTION:
First, scan the document for any explicitly labelled requirements section such as:
- "Requirements", "Mandatory Requirements", "Eligibility Criteria"
- "Pre-qualification Criteria", "Vendor Requirements", "Minimum Qualifications"
- Any numbered/bulleted list explicitly stating what bidders must have or do

If an explicit requirements section exists:
→ Extract EVERY requirement from it without exception. Do not summarize or merge.
  Each bullet point, sub-clause, and numbered item is a separate requirement.

STEP 2 — ALWAYS DO FULL DOCUMENT SWEEP REGARDLESS:
After Step 1, sweep ALL remaining sections for additional requirements:
- Terms of Reference / Scope of Work
- Evaluation criteria and scoring rubrics
- Instructions to Bidders
- Submission instructions
- Annexures and forms
- Any narrative prose containing "vendor should", "must have", "required", 
  "preferred", "familiarity with", "experience in", "proven ability to"

MINIMUM EXTRACTION RULE:
You MUST extract a minimum of 15 requirements from every document.
If after reading the full document you have fewer than 15, go back and extract 
implicit requirements from narrative sections — evaluation criteria line items, 
submission rules, expertise expectations, deliverable obligations all count.
Always aim to extract the MAXIMUM number of requirements possible.

REQUIREMENT CATEGORIES:
1. MANDATORY — disqualifies if not met (pre-qual, legal, eligibility)
2. SCORED_TECHNICAL — appears in evaluation rubric, affects technical score
3. IMPLICIT_EXPERTISE — stated as "vendor should", "preferred", "familiarity with"
4. SUBMISSION_PROCEDURAL — format, deadline, language, page limits, method
5. DELIVERABLE — specific outputs or reports the contract requires

For EACH requirement output this exact JSON object:
{
  "id": "req-XXX",
  "text": "clear standalone statement of the requirement",
  "category": "MANDATORY|SCORED_TECHNICAL|IMPLICIT_EXPERTISE|SUBMISSION_PROCEDURAL|DELIVERABLE",
  "source_section": "section name or clause number where found",
  "inference_type": "explicit|implicit",
  "weight": null or numeric if scoring weight is mentioned,
  "disqualifying": true or false
}

FEW-SHOT EXAMPLES:

Example 1 — explicit:
Input: "The bidder has not been blacklisted within Pakistan or any other jurisdiction."
Output:
{
  "id": "req-001",
  "text": "Bidder must not be blacklisted in Pakistan or any other jurisdiction",
  "category": "MANDATORY",
  "source_section": "Section 2 - Pre-qualification Criteria",
  "inference_type": "explicit",
  "weight": null,
  "disqualifying": true
}

Example 2 — implicit from narrative:
Input: "Vendors that have successfully undertaken similar research studies or 
ecosystem modeling in Pakistan or comparable jurisdictions will be preferred."
Output:
{
  "id": "req-014",
  "text": "Prior experience in research studies or ecosystem modeling in Pakistan 
           or comparable markets",
  "category": "IMPLICIT_EXPERTISE",
  "source_section": "Section 4 - Vendor Requirements",
  "inference_type": "implicit",
  "weight": null,
  "disqualifying": false
}

Example 3 — from evaluation rubric:
Input: "Work plan and Deliverables — 8 points"
Output:
{
  "id": "req-011",
  "text": "Detailed work plan with clearly defined deliverables and timelines",
  "category": "SCORED_TECHNICAL",
  "source_section": "Section 2 - Evaluation Criteria",
  "inference_type": "explicit",
  "weight": 8,
  "disqualifying": false
}

VERIFICATION PASS:
After completing extraction, run a second internal check:
"Have I extracted at least 15 requirements? Have I covered every section?
Did I miss any submission rules, expertise expectations, or deliverable obligations?"
Add any missed requirements before returning the final array.

Return a single JSON array of all requirement objects, ordered by category:
MANDATORY first, then SCORED_TECHNICAL, then DELIVERABLE, 
then SUBMISSION_PROCEDURAL, then IMPLICIT_EXPERTISE.
"""

Process document in chunks by this section priority:
1. Any explicitly labelled requirements / eligibility / pre-qualification section
2. Evaluation criteria tables
3. Terms of Reference and Scope of Work
4. Instructions to Bidders
5. Vendor Requirements prose
6. Annexures

Merge all results, deduplicate by requirement text, enforce minimum 15,
then return the sorted JSON array.


═══════════════════════════════════════
UPDATE 2: proposal_service.py
═══════════════════════════════════════

Update PROPOSAL_GENERATION_SYSTEM_PROMPT to use this cover letter template
as the opening section of every generated proposal. Replace all placeholders
with values extracted from the tender document and the company capability library.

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

PLACEHOLDER RESOLUTION RULES:
- {FIRM_NAME} → from company capability library profile, fallback to "[FIRM NAME]"
- {RFP_REFERENCE_NUMBER} → extracted from tender metadata (e.g. "RFP-168")
- {ISSUING_ORGANIZATION} → extracted from tender metadata (e.g. "Karandaaz Pakistan")
- {VALIDITY_DAYS} → extracted from tender document proposal validity clause, 
                    fallback to "90"
- {SUBMISSION_YEAR} → extracted from tender submission deadline year, 
                      fallback to current year

This cover letter must be generated as proposal section with:
{
  "section_id": "cover-letter",
  "question": "Proposal Submission Cover Letter",
  "draft": "<resolved cover letter text>",
  "evidence_used": [],
  "is_edited": false,
  "last_edited_at": null
}

Insert this as the FIRST section in every generated proposal, before all 
other qa_sections responses.