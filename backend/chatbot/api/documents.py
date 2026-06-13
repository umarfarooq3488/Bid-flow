from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
import tempfile
import os
import asyncio
from pathlib import Path

from chatbot.models.api_models import FileType, CapabilityDoc
from chatbot.core.config import settings
from chatbot.services.capability_store import get_capability_store
from chatbot.services.vector_service import get_vector_service
from middleware.auth import verify_firebase_token

router = APIRouter(
    prefix="/knowledge-base",  # Add this prefix here
    tags=["RAG"]
)


def _parse_tabular_file(file_path: str, file_type: FileType, filename: str) -> list[dict]:
    import csv
    import openpyxl
    import uuid

    records = []
    
    if file_type == FileType.CSV:
        try:
            with open(file_path, "r", encoding="utf-8", errors="replace") as f:
                reader = csv.reader(f)
                rows = list(reader)
        except Exception as e:
            raise ValueError(f"Failed to read CSV: {e}")
            
        if not rows:
            return []
            
        header_row_idx = 0
        for idx, r in enumerate(rows):
            if any(str(cell).strip() for cell in r if cell is not None):
                header_row_idx = idx
                break
        headers = [str(c).strip() for c in rows[header_row_idx] if c is not None]
        data_rows = rows[header_row_idx+1:]
        
    elif file_type == FileType.XLSX:
        try:
            wb = openpyxl.load_workbook(file_path, data_only=True)
            sheet = None
            for name in wb.sheetnames:
                if "Capability Library" in name:
                    sheet = wb[name]
                    break
            if sheet is None:
                sheet = wb.worksheets[0]
                
            rows = list(sheet.iter_rows(values_only=True))
        except Exception as e:
            raise ValueError(f"Failed to read Excel: {e}")
            
        if not rows:
            return []
            
        header_row_idx = 0
        for idx, r in enumerate(rows):
            if any(c is not None for c in r):
                header_row_idx = idx
                break
        headers = [str(c).strip() if c is not None else "" for c in rows[header_row_idx]]
        data_rows = rows[header_row_idx+1:]
    else:
        return []

    # Map headers to standard keys
    key_mapping = {
        "cap id": "id",
        "id": "id",
        "domain": "domain",
        "sector": "domain",
        "project summary": "project_summary",
        "summary": "project_summary",
        "certification": "certification",
        "certifications": "certification",
        "year completed": "year_completed",
        "year": "year_completed",
        "contract value": "contract_value",
        "value": "contract_value",
        "duration (months)": "duration_months",
        "duration": "duration_months",
        "client type": "client_type",
        "client": "client_type",
    }
    
    mapped_headers = {}
    for idx, h in enumerate(headers):
        h_lower = h.lower().strip()
        for k, val in key_mapping.items():
            if k in h_lower:
                mapped_headers[val] = idx
                break

    for r in data_rows:
        row_vals = [c for c in r if c is not None and str(c).strip()]
        if not row_vals:
            continue
            
        rec = {}
        for key, col_idx in mapped_headers.items():
            if col_idx < len(r):
                val = r[col_idx]
                if val is not None:
                    rec[key] = val
                        
        cap_id = str(rec.get("id") or f"CAP-{uuid.uuid4().hex[:8].upper()}").strip()
        rec["id"] = cap_id
        
        if "year_completed" in rec:
            try:
                rec["year_completed"] = int(float(str(rec["year_completed"]).replace(",", "").strip()))
            except Exception:
                rec["year_completed"] = None
                
        if "duration_months" in rec:
            try:
                rec["duration_months"] = int(float(str(rec["duration_months"]).replace(",", "").strip()))
            except Exception:
                rec["duration_months"] = None
                
        if "client_type" in rec:
            ct = str(rec["client_type"]).strip().lower()
            if "federal" in ct:
                rec["client_type"] = "Federal Govt"
            elif "provincial" in ct:
                rec["client_type"] = "Provincial Govt"
            elif "private" in ct or "corporate" in ct:
                rec["client_type"] = "Private Sector"
            elif "international" in ct or "global" in ct:
                rec["client_type"] = "International"
            else:
                rec["client_type"] = "Private Sector"
        else:
            rec["client_type"] = "Private Sector"
            
        if "contract_value" in rec:
            rec["contract_value"] = str(rec["contract_value"]).strip()
            
        rec["project_summary"] = str(rec.get("project_summary") or f"Capability record from {filename}").strip()
        rec["domain"] = str(rec.get("domain") or "Other").strip()
        rec["certification"] = str(rec.get("certification") or "N/A").strip()
        
        records.append(rec)
        
    return records


_EXT_TO_FILETYPE = {
    ".pdf": FileType.PDF,
    ".txt": FileType.TXT,
    ".csv": FileType.CSV,
    ".doc": FileType.DOC,
    ".docx": FileType.DOCX,
    ".ppt": FileType.PPT,
    ".pptx": FileType.PPTX,
    ".xlsx": FileType.XLSX,
}

def _response(data):
    return {"success": True, "data": data, "error": None}


@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    user: dict = Depends(verify_firebase_token),
):
    """Upload and process a capability document for the authenticated user."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="A filename is required")

    # Validate file type
    file_extension = Path(file.filename).suffix.lower()
    if file_extension not in _EXT_TO_FILETYPE:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {file_extension}")

    file_type = _EXT_TO_FILETYPE[file_extension]

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(content) > settings.max_file_size:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds the 50MB limit")

    # Save uploaded file temporarily
    tmp_file_path = ""
    with tempfile.NamedTemporaryFile(delete=False, suffix=file_extension) as tmp_file:
        tmp_file.write(content)
        tmp_file_path = tmp_file.name

    try:
        # Process document
        namespace = str(user["uid"])
        store = await get_capability_store()
        vector_service = await get_vector_service()

        if file_type in (FileType.CSV, FileType.XLSX):
            try:
                records = _parse_tabular_file(tmp_file_path, file_type, file.filename)
            except ValueError as ve:
                raise HTTPException(status_code=400, detail=str(ve))

            if not records:
                raise HTTPException(status_code=400, detail="No valid data rows found in the uploaded file")

            from datetime import datetime, UTC

            docs_to_save = []
            for rec in records:
                doc = CapabilityDoc(
                    id=rec["id"],
                    filename=file.filename,
                    uploaded_at=datetime.now(UTC).isoformat(),
                    size_bytes=len(content),
                    status="ready",
                    domain=rec["domain"],
                    certification=rec["certification"],
                    year_completed=rec.get("year_completed"),
                    contract_value=rec.get("contract_value"),
                    duration_months=rec.get("duration_months"),
                    client_type=rec.get("client_type"),
                    project_summary=rec["project_summary"],
                    chunk_count=1,
                )
                docs_to_save.append(doc)

            # Ingest to Pinecone
            texts = []
            metadatas = []
            ids = []

            for rec in records:
                cap_id = rec["id"]
                row_str = []
                row_str.append(f"Cap ID: {cap_id}")
                row_str.append(f"Domain: {rec['domain']}")
                row_str.append(f"Project Summary: {rec['project_summary']}")
                row_str.append(f"Certification: {rec['certification']}")
                if rec.get("year_completed"):
                    row_str.append(f"Year Completed: {rec['year_completed']}")
                if rec.get("contract_value"):
                    row_str.append(f"Contract Value: {rec['contract_value']}")
                if rec.get("duration_months"):
                    row_str.append(f"Duration (months): {rec['duration_months']}")
                row_str.append(f"Client Type: {rec['client_type']}")

                content_text = "\n".join(row_str)
                texts.append(content_text)

                metadatas.append({
                    "document_id": cap_id,
                    "source_file": file.filename,
                    "chunk_index": 0,
                    "namespace": namespace,
                    "domain": rec["domain"],
                    "certification": rec["certification"],
                })
                ids.append(f"{cap_id}-0")

            await vector_service.initialize()
            vector_store = vector_service._get_vector_store(namespace)
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(
                None,
                lambda: vector_store.add_texts(
                    texts=texts,
                    metadatas=metadatas,
                    ids=ids,
                    namespace=namespace,
                ),
            )

            await store.add_multiple_docs(namespace, docs_to_save)
            return _response(docs_to_save)

        else:
            document_id = store.create_document_id()
            result = await vector_service.add_document(
                tmp_file_path,
                file.filename,
                file_type,
                namespace,
                document_id,
            )
            doc = await store.add_doc(
                owner_id=namespace,
                filename=file.filename,
                file_type=file_type,
                size_bytes=len(content),
                chunk_count=int(result["chunk_count"]),
                document_id=document_id,
            )

            return _response(doc)

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload error: {e}")
    finally:
        # Clean up temporary file
        try:
            if tmp_file_path:
                os.unlink(tmp_file_path)
        except Exception:
            pass
