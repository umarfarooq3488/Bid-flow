import asyncio
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import uuid4

from chatbot.models.api_models import CapabilityDoc, CapabilityLibraryStats, FileType


class CapabilityStore:
    """Small JSON metadata store for capability documents.

    Pinecone stores chunks for semantic search. This store tracks user-visible
    document rows so the library can list, summarize, and delete uploads.
    """

    def __init__(self, storage_path: Path | None = None) -> None:
        root = Path(__file__).resolve().parents[2]
        self.storage_path = storage_path or root / "data" / "capability_docs.json"
        self._lock = asyncio.Lock()

    async def list_docs(self, owner_id: str) -> list[CapabilityDoc]:
        records = await self._read_records()
        docs = [
            CapabilityDoc(**record["doc"])
            for record in records
            if record.get("owner_id") == owner_id
        ]
        return sorted(docs, key=lambda doc: doc.uploaded_at, reverse=True)

    async def add_doc(
        self,
        owner_id: str,
        filename: str,
        file_type: FileType,
        size_bytes: int,
        chunk_count: int,
        document_id: str | None = None,
    ) -> CapabilityDoc:
        doc = CapabilityDoc(
            id=document_id or self.create_document_id(),
            filename=filename,
            uploaded_at=datetime.now(UTC).isoformat(),
            size_bytes=size_bytes,
            status="ready",
            domain=self._infer_domain(filename),
            project_summary=f"Capability document uploaded from {filename}",
            chunk_count=chunk_count,
        )

        async with self._lock:
            records = await self._read_records_unlocked()
            records.append(
                {
                    "owner_id": owner_id,
                    "namespace": owner_id,
                    "file_type": file_type.value,
                    "doc": doc.model_dump(),
                }
            )
            await self._write_records_unlocked(records)

        return doc

    async def add_multiple_docs(
        self,
        owner_id: str,
        docs: list[CapabilityDoc],
    ) -> None:
        async with self._lock:
            records = await self._read_records_unlocked()
            for doc in docs:
                records.append(
                    {
                        "owner_id": owner_id,
                        "namespace": owner_id,
                        "file_type": FileType.CSV.value if doc.filename.endswith(".csv") else FileType.XLSX.value,
                        "doc": doc.model_dump(),
                    }
                )
            await self._write_records_unlocked(records)

    async def delete_doc(self, owner_id: str, document_id: str) -> CapabilityDoc | None:
        async with self._lock:
            records = await self._read_records_unlocked()
            deleted: CapabilityDoc | None = None
            remaining: list[dict[str, Any]] = []

            for record in records:
                doc = CapabilityDoc(**record["doc"])
                if record.get("owner_id") == owner_id and doc.id == document_id:
                    deleted = doc
                    continue
                remaining.append(record)

            if deleted:
                await self._write_records_unlocked(remaining)

            return deleted

    async def get_stats(self, owner_id: str) -> CapabilityLibraryStats:
        docs = await self.list_docs(owner_id)
        domains = sorted({doc.domain for doc in docs if doc.domain})
        certifications = sorted(
            {
                doc.certification
                for doc in docs
                if doc.certification and doc.certification != "N/A"
            }
        )
        return CapabilityLibraryStats(
            total_docs=len(docs),
            domains_covered=domains,
            certifications=certifications,
            last_updated=docs[0].uploaded_at if docs else "",
        )

    def create_document_id(self) -> str:
        return f"CAP-{uuid4().hex[:8].upper()}"

    async def _read_records(self) -> list[dict[str, Any]]:
        async with self._lock:
            return await self._read_records_unlocked()

    async def _read_records_unlocked(self) -> list[dict[str, Any]]:
        if not self.storage_path.exists():
            return []
        content = await asyncio.to_thread(self.storage_path.read_text, encoding="utf-8")
        if not content.strip():
            return []
        data = json.loads(content)
        return data if isinstance(data, list) else []

    async def _write_records_unlocked(self, records: list[dict[str, Any]]) -> None:
        self.storage_path.parent.mkdir(parents=True, exist_ok=True)
        content = json.dumps(records, indent=2)
        await asyncio.to_thread(self.storage_path.write_text, content, encoding="utf-8")

    def _infer_domain(self, filename: str) -> str | None:
        stem = Path(filename).stem.replace("_", " ").replace("-", " ").strip()
        if not stem:
            return None
        words = [word.capitalize() for word in stem.split()[:3]]
        return " ".join(words)


_capability_store: CapabilityStore | None = None


async def get_capability_store() -> CapabilityStore:
    global _capability_store
    if _capability_store is None:
        _capability_store = CapabilityStore()
    return _capability_store
