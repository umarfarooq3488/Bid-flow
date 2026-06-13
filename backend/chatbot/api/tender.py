import os
import tempfile
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile

from chatbot.core.config import settings
from chatbot.models.api_models import (
    ComplianceResult,
    ExtractionResult,
    FileType,
    ProposalResult,
    ProposalSection,
    ProposalUpdateRequest,
    TenderSummary,
    WinScore,
)
from chatbot.services.compliance_service import ComplianceParseError, get_compliance_service
from chatbot.services.extraction_service import ExtractionParseError, get_extraction_service
from chatbot.services.proposal_service import get_proposal_service
from chatbot.services.scoring_service import get_scoring_service
from chatbot.services.vector_service import get_vector_service
from middleware.auth import verify_firebase_token

router = APIRouter(prefix="/tenders", tags=["tenders"])

_TENDER_FILE_TYPES = {
    ".pdf": FileType.PDF,
    ".docx": FileType.DOCX,
}


def _response(data):
    return {"success": True, "data": data, "error": None}


def _namespace(tender_id: str) -> str:
    return f"tender_{tender_id}"


def _with_compliance_summary(compliance: dict | None) -> dict | None:
    if not compliance:
        return None
    total = len(compliance.get("items") or [])
    passed = int(compliance.get("pass_count") or 0)
    partial = int(compliance.get("partial_count") or 0)
    failed = int(compliance.get("fail_count") or 0)
    overall = round(((passed + partial * 0.5) / total) * 100) if total else 0
    return {
        **compliance,
        "summary": {
            "total": total,
            "pass": passed,
            "partial": partial,
            "fail": failed,
            "overall_percentage": overall,
        },
    }


def _assert_owned(extraction: dict | None, user: dict) -> dict:
    if not extraction:
        raise HTTPException(status_code=404, detail="Tender not found")
    if extraction.get("user_id") and extraction.get("user_id") != str(user["uid"]):
        raise HTTPException(status_code=404, detail="Tender not found")
    return extraction


@router.get("/health")
async def tender_health():
    return _response({"service": "tender", "status": "online"})


@router.post("/upload")
async def upload_tender(
    file: UploadFile = File(...),
    user_id: str | None = Form(default=None),
    user: dict = Depends(verify_firebase_token),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="A filename is required")

    file_extension = Path(file.filename).suffix.lower()
    if file_extension not in _TENDER_FILE_TYPES:
        raise HTTPException(status_code=415, detail="Only PDF and DOCX tender files are supported")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(content) > settings.max_file_size:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds the 50MB limit")

    tender_id = str(uuid4())
    owner_id = user_id or str(user["uid"])
    namespace = _namespace(tender_id)
    uploaded_at = datetime.now(UTC).isoformat()
    tmp_file_path = ""

    with tempfile.NamedTemporaryFile(delete=False, suffix=file_extension) as tmp_file:
        tmp_file.write(content)
        tmp_file_path = tmp_file.name

    try:
        vector_service = await get_vector_service()
        await vector_service.add_document(
            tmp_file_path,
            file.filename,
            _TENDER_FILE_TYPES[file_extension],
            namespace,
            tender_id,
        )

        extraction_service = await get_extraction_service()
        # Pass the user's capability namespace so the extraction prompt is
        # enriched with the company's proven domain expertise.
        capability_ns = str(user["uid"])
        extraction = await extraction_service.extract(
            tender_id, capability_namespace=capability_ns
        )
        extraction.uploaded_at = uploaded_at
        extraction.user_id = owner_id
        await vector_service.save_extraction_result(namespace, extraction.model_dump())
        return _response(extraction)
    except ExtractionParseError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Tender upload error: {exc}")
    finally:
        try:
            if tmp_file_path:
                os.unlink(tmp_file_path)
        except Exception:
            pass


@router.get("/{tender_id}")
async def get_tender(
    tender_id: str,
    user: dict = Depends(verify_firebase_token),
):
    vector_service = await get_vector_service()
    extraction = await vector_service.get_extraction_result(_namespace(tender_id))
    extraction = _assert_owned(extraction, user)
    return _response(ExtractionResult(**extraction))


@router.get("/{tender_id}/workspace")
async def get_tender_workspace(
    tender_id: str,
    user: dict = Depends(verify_firebase_token),
):
    vector_service = await get_vector_service()
    artifacts = await vector_service.get_tender_artifacts(_namespace(tender_id))
    extraction = _assert_owned(artifacts.get("tender"), user)
    return _response(
        {
            "tender": ExtractionResult(**extraction),
            "compliance": _with_compliance_summary(artifacts.get("compliance")),
            "score": artifacts.get("score"),
            "proposal": artifacts.get("proposal"),
        }
    )


async def _get_owned_extraction(tender_id: str, user: dict) -> dict:
    vector_service = await get_vector_service()
    extraction = await vector_service.get_extraction_result(_namespace(tender_id))
    return _assert_owned(extraction, user)


@router.post("/{tender_id}/compliance")
async def run_compliance_check(
    tender_id: str,
    force: bool = Query(default=False),
    user: dict = Depends(verify_firebase_token),
):
    await _get_owned_extraction(tender_id, user)
    namespace = _namespace(tender_id)
    vector_service = await get_vector_service()
    if not force:
        cached = await vector_service.get_compliance_result(namespace)
        if cached:
            return _response(ComplianceResult(**cached))

    try:
        compliance_service = await get_compliance_service()
        # Capability library vectors live under the user's UID namespace,
        # not the hardcoded "capability_library" namespace.
        capability_ns = str(user["uid"])
        result = await compliance_service.check(tender_id, capability_namespace=capability_ns)
        return _response(result)
    except ComplianceParseError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Compliance check error: {exc}")


@router.get("/{tender_id}/compliance")
async def get_compliance_check(
    tender_id: str,
    user: dict = Depends(verify_firebase_token),
):
    await _get_owned_extraction(tender_id, user)
    vector_service = await get_vector_service()
    cached = await vector_service.get_compliance_result(_namespace(tender_id))
    if not cached:
        raise HTTPException(status_code=404, detail="Compliance check has not been run")
    return _response(ComplianceResult(**cached))


@router.post("/{tender_id}/score")
async def run_win_score(
    tender_id: str,
    force: bool = Query(default=False),
    user: dict = Depends(verify_firebase_token),
):
    await _get_owned_extraction(tender_id, user)
    namespace = _namespace(tender_id)
    vector_service = await get_vector_service()
    if not force:
        cached = await vector_service.get_win_score(namespace)
        if cached:
            return _response(WinScore(**cached))

    try:
        scoring_service = await get_scoring_service()
        result = await scoring_service.score(tender_id)
        return _response(result)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Scoring error: {exc}")


@router.get("/{tender_id}/score")
async def get_win_score(
    tender_id: str,
    user: dict = Depends(verify_firebase_token),
):
    await _get_owned_extraction(tender_id, user)
    vector_service = await get_vector_service()
    cached = await vector_service.get_win_score(_namespace(tender_id))
    if not cached:
        raise HTTPException(status_code=404, detail="Win score has not been run")
    return _response(WinScore(**cached))


@router.post("/{tender_id}/proposal/generate")
async def generate_proposal(
    tender_id: str,
    force: bool = Query(default=False),
    user: dict = Depends(verify_firebase_token),
):
    await _get_owned_extraction(tender_id, user)
    namespace = _namespace(tender_id)
    vector_service = await get_vector_service()
    if not force:
        cached = await vector_service.get_proposal_result(namespace)
        if cached:
            return _response(ProposalResult(**cached))

    try:
        proposal_service = await get_proposal_service()
        capability_ns = str(user["uid"])
        result = await proposal_service.generate_all(tender_id, capability_namespace=capability_ns)
        return _response(result)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Proposal generation error: {exc}")


@router.post("/{tender_id}/proposal")
async def generate_proposal_compat(
    tender_id: str,
    force: bool = Query(default=False),
    user: dict = Depends(verify_firebase_token),
):
    return await generate_proposal(tender_id=tender_id, force=force, user=user)


@router.get("/{tender_id}/proposal")
async def get_proposal(
    tender_id: str,
    user: dict = Depends(verify_firebase_token),
):
    await _get_owned_extraction(tender_id, user)
    vector_service = await get_vector_service()
    cached = await vector_service.get_proposal_result(_namespace(tender_id))
    if not cached:
        raise HTTPException(status_code=404, detail="Proposal has not been generated")
    return _response(ProposalResult(**cached))


@router.post("/{tender_id}/proposal/{section_id}/regenerate")
async def regenerate_proposal_section(
    tender_id: str,
    section_id: str,
    user: dict = Depends(verify_firebase_token),
):
    await _get_owned_extraction(tender_id, user)
    try:
        proposal_service = await get_proposal_service()
        capability_ns = str(user["uid"])
        result = await proposal_service.regenerate_section(tender_id, section_id, capability_namespace=capability_ns)
        return _response(result)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Proposal regeneration error: {exc}")


@router.patch("/{tender_id}/proposal/{section_id}")
async def update_proposal_section(
    tender_id: str,
    section_id: str,
    body: ProposalUpdateRequest,
    user: dict = Depends(verify_firebase_token),
):
    await _get_owned_extraction(tender_id, user)
    try:
        proposal_service = await get_proposal_service()
        result = await proposal_service.update_section(tender_id, section_id, body.draft)
        return _response(result)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Proposal update error: {exc}")


@router.get("")
async def list_tenders(user: dict = Depends(verify_firebase_token)):
    vector_service = await get_vector_service()
    workspaces = await vector_service.list_tender_workspaces(str(user["uid"]))
    
    summaries = []
    for ws in workspaces:
        tender = ws.get("tender") or {}
        score = ws.get("score")
        proposal = ws.get("proposal")
        
        win_score = score.get("overall_score") if score else None
        has_proposal = True if proposal and proposal.get("sections") else False
        
        summaries.append(
            TenderSummary(
                tender_id=tender.get("tender_id") or "",
                title=tender.get("title") or "Untitled Tender",
                issuing_org=tender.get("issuing_org") or "Unknown",
                submission_deadline=tender.get("submission_deadline"),
                domain=tender.get("domain") or "Other",
                uploaded_at=tender.get("uploaded_at"),
                win_score=win_score,
                has_proposal=has_proposal
            )
        )
        
    return _response(summaries)


@router.delete("/{tender_id}")
async def delete_tender(
    tender_id: str,
    user: dict = Depends(verify_firebase_token),
):
    namespace = _namespace(tender_id)
    vector_service = await get_vector_service()
    extraction = await vector_service.get_extraction_result(namespace)
    if not extraction:
        raise HTTPException(status_code=404, detail="Tender not found")
    if extraction.get("user_id") and extraction.get("user_id") != str(user["uid"]):
        raise HTTPException(status_code=404, detail="Tender not found")
    await vector_service.clear_knowledge_base(namespace)
    return {"success": True}
