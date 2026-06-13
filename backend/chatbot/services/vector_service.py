import json
import os
import logging
from typing import List, Dict, Any, Optional
from pathlib import Path
import asyncio

# Pinecone imports (new SDK)
from pinecone import Pinecone, ServerlessSpec
try:
    from langchain_pinecone import PineconeVectorStore
except ImportError:
    from langchain_pinecone import Pinecone as PineconeVectorStore
from langchain_openai import OpenAIEmbeddings

# LangChain imports
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.document_loaders import (
    PyPDFLoader,
    TextLoader,
    CSVLoader,
    Docx2txtLoader,
    UnstructuredPowerPointLoader,
)
from langchain.schema import Document
from langchain.vectorstores.base import VectorStore

# Your models
from chatbot.models.api_models import FileType, KnowledgeBaseInfo, SearchQuery, SearchResponse
from chatbot.core.config import settings

logger = logging.getLogger(__name__)

# Namespace constant for the company capability library
CAPABILITY_LIBRARY_NS = "capability_library"
EXTRACTION_SENTINEL_ID = "__extraction_result__"
COMPLIANCE_SENTINEL_ID = "__compliance_result__"
WIN_SCORE_SENTINEL_ID = "__win_score__"
PROPOSAL_SENTINEL_ID = "__proposal_sections__"


class VectorStoreService:
    """Vector store service using Pinecone with namespace-based isolation.

    Uses a SINGLE shared index (bid-engine) with different namespaces
    per tender or for the capability library.
    """

    def __init__(self):
        self.pc: Optional[Pinecone] = None
        self.embeddings: Optional[OpenAIEmbeddings] = None
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200,
            length_function=len,
        )

    async def initialize(self):
        """Initialize Pinecone client and embeddings once for the app"""
        if self.pc and self.embeddings:
            return
        try:
            api_key = os.getenv("PINECONE_API_KEY")
            if not api_key:
                raise ValueError("PINECONE_API_KEY not found in environment variables")
            self.pc = Pinecone(api_key=api_key)

            openai_api_key = os.getenv("OPENAI_API_KEY")
            if not openai_api_key:
                raise ValueError("OPENAI_API_KEY not found in environment variables")
            self.embeddings = OpenAIEmbeddings(
                api_key=openai_api_key,
                model=settings.embedding_model,
                dimensions=settings.embedding_dimensions,
            )

            # Ensure the shared index exists on startup
            await self._ensure_shared_index_exists()

            logger.info("✅ Vector store service initialized successfully")
        except Exception as e:
            logger.error(f"Failed to initialize vector store service: {e}")
            raise

    async def _ensure_shared_index_exists(self):
        """Create the shared bid-engine index ONCE on startup if it doesn't already exist."""
        index_name = settings.pinecone_index_name  # "bid-engine"
        loop = asyncio.get_event_loop()
        existing = await loop.run_in_executor(
            None, lambda: [idx["name"] for idx in self.pc.list_indexes()]
        )
        if index_name not in existing:
            logger.info(f"Creating shared index: {index_name}")
            await loop.run_in_executor(
                None,
                lambda: self.pc.create_index(
                    name=index_name,
                    dimension=settings.embedding_dimensions,
                    metric="cosine",
                    spec=ServerlessSpec(
                        cloud=settings.pinecone_cloud or "aws",
                        region=settings.pinecone_region or "us-east-1",
                    ),
                ),
            )
            # Wait for ready
            while True:
                status = await loop.run_in_executor(
                    None, lambda: self.pc.describe_index(index_name).status
                )
                if status.ready:
                    break
                logger.info(f"Waiting for index '{index_name}' to be ready...")
                await asyncio.sleep(5)
        logger.info(f"Shared index '{index_name}' is ready.")

    def _get_index_name(self) -> str:
        """Always returns the single shared index name."""
        return settings.pinecone_index_name

    # Domain → capability keywords used when enriching CSV rows for semantic search.
    # These expand terse CSV summaries into descriptive statements that can
    # match against specific RFP requirements via vector similarity.
    _DOMAIN_KEYWORDS: dict[str, str] = {
        "ERP Implementation": (
            "enterprise resource planning, ERP modules, financial management, "
            "HR management, payroll, procurement, inventory, project management, "
            "multi-tenant, role-based access control, Active Directory, AGPR integration, "
            "bilingual UI, e-procurement, mobile HR portal, ERP go-live, UAT, data migration"
        ),
        "Cybersecurity": (
            "cybersecurity framework, ISO/IEC 27001, NIST, network security, "
            "SIEM, log retention, penetration testing, zero-trust architecture, "
            "SOC, incident response, vulnerability assessment, firewall, DMZ, "
            "data residency, encryption, access control, security audit"
        ),
        "Cloud Infrastructure": (
            "cloud infrastructure, uptime SLA, disaster recovery, RTO, RPO, "
            "data residency, backup, auto-scaling, virtualisation, server management, "
            "99.5% availability, load balancing, cloud migration"
        ),
        "Network Design": (
            "network architecture, LAN/WAN design, perimeter security, DMZ, "
            "internal segmentation, firewall, VPN, network monitoring, bandwidth"
        ),
        "Hospital IT": (
            "hospital management system, HMS, HIS, patient records, EMR, EHR, "
            "healthcare IT, clinical workflows, laboratory, pharmacy, billing"
        ),
        "LMS Development": (
            "learning management system, LMS, e-learning, training platform, "
            "course management, user management, content delivery, certification tracking"
        ),
        "Mobile Banking": (
            "mobile application, Android, iOS, fintech, banking, payment gateway, "
            "transaction management, security, API integration, mobile-responsive"
        ),
        "Fleet Management": (
            "fleet management, GPS tracking, vehicle maintenance, fuel management, "
            "driver management, route optimisation, asset tracking"
        ),
        "Road Construction": (
            "civil works, road construction, infrastructure project, project management, "
            "milestone delivery, contractor management, quality assurance"
        ),
        "Bridge Engineering": (
            "structural engineering, bridge construction, civil infrastructure, "
            "project management, quality control, safety compliance"
        ),
        "Solar Energy": (
            "renewable energy, solar PV, energy management, grid integration, "
            "installation, maintenance, performance monitoring"
        ),
        "Medical Equipment": (
            "medical devices, equipment supply, biomedical, maintenance, calibration, "
            "regulatory compliance, healthcare procurement"
        ),
        "XBRL Taxonomy Development": (
            "XBRL taxonomy, taxonomy development, eXtensible Business Reporting Language, "
            "taxonomy schema, namespace, linkbase, label linkbase, reference linkbase, "
            "calculation linkbase, presentation linkbase, definition linkbase, "
            "data element, concept, dimension, domain, hierarchy, "
            "IFRS taxonomy, regulatory reporting taxonomy, financial reporting taxonomy, "
            "taxonomy architecture, taxonomy design, taxonomy construction, "
            "instance document, XBRL instance, inline XBRL, iXBRL, "
            "taxonomy validation, conformance testing, Arelle, taxonomy tooling, "
            "XBRL International, XBRL standards, SBP taxonomy, SECP taxonomy, "
            "banking taxonomy, insurance taxonomy, capital market taxonomy"
        ),
        "IFRS Standards Compliance": (
            "IFRS, International Financial Reporting Standards, IFRS 9, IFRS 7, IFRS 17, "
            "IFRS 15, IFRS 13, IFRS 1, IAS 32, IAS 36, IAS 30, "
            "financial instruments, disclosure, hedge accounting, fair value, "
            "IFRS alignment, IFRS mapping, IFRS taxonomy alignment, "
            "accounting standards, financial statement, regulatory compliance, "
            "ICAP, CA ICAP, chartered accountant, IFRS specialization"
        ),
        "IFRS Taxonomy Localisation": (
            "IFRS taxonomy localisation, local GAAP, Companies Act 2017, "
            "SECP regulations, extension taxonomy, namespace extension, "
            "local disclosure, regulatory mapping, taxonomy customisation, "
            "Pakistan regulatory context, company law, SRO, "
            "localisation, country-specific taxonomy"
        ),
        "Regulatory Taxonomy – ESEF": (
            "ESEF, European Single Electronic Format, ESMA, iXBRL tagging, "
            "annual report tagging, inline XBRL, European taxonomy, "
            "ESEF regulation, ESEF implementation, ESEF compliance, "
            "listed company reporting, European regulatory reporting"
        ),
        "Data Point Model (DPM) Development": (
            "data point model, DPM, metric, dimension, domain, hierarchy, "
            "business rules, validation rules, supervisory reporting, "
            "prudential reporting, regulatory data model, "
            "EBA DPM, central bank reporting, data governance"
        ),
        "Taxonomy Documentation and Governance": (
            "taxonomy documentation, data element dictionary, "
            "taxonomy architecture document, implementation guide, user manual, "
            "version control, governance framework, change management, "
            "taxonomy governance, documentation package, preparers guide"
        ),
        "Taxonomy Testing and Validation": (
            "taxonomy testing, validation testing, conformance testing, "
            "XBRL validation, structural validation, business rule testing, "
            "zero-error conformance, Arelle validation, test instance document, "
            "remediation, error resolution, quality assurance testing"
        ),
        "Change Management and Version Control": (
            "change management, version control, change request workflow, "
            "impact assessment, approval matrix, version numbering, changelog, "
            "CR process, taxonomy versioning, release management"
        ),
        "Data Protection and Information Security": (
            "data protection, information security, ISO 27001, ISMS, "
            "GDPR, privacy, risk assessment, asset register, security policy, "
            "data governance, confidentiality, access control, cybersecurity"
        ),
        "Stakeholder Engagement and Training": (
            "stakeholder engagement, stakeholder workshop, roundtable, "
            "industry consultation, feedback management, resolution register, "
            "public consultation, regulatory engagement, outreach"
        ),
        "Capacity Building and Training": (
            "capacity building, training programme, train-the-trainer, "
            "XBRL training, taxonomy training, workshop, awareness session, "
            "knowledge transfer, staff training, preparers training"
        ),
        "XBRL Instance Document Development": (
            "instance document, XBRL instance, sample instance, "
            "test instance, instance document creation, tagging, "
            "xbrl filing, submission testing, validation"
        ),
        "Regulatory Reporting Framework": (
            "regulatory reporting, reporting framework, data collection template, "
            "automated validation, reporting portal, digital reporting, "
            "financial reporting, supervisory reporting, regulatory submission, "
            "reporting system, e-reporting, structured data reporting"
        ),
        "Quality Assurance for Taxonomy Projects": (
            "quality assurance, QA framework, peer review, "
            "automated validation, test library, sign-off checklist, "
            "quality control, deliverable review, project quality"
        ),
        "Taxonomy Architecture Design": (
            "taxonomy architecture, schema design, namespace design, "
            "modular taxonomy, extensibility, naming convention, "
            "schema file structure, taxonomy modular design, "
            "XBRL best practices, taxonomy framework design"
        ),
        "IFRS Standards Advisory": (
            "IFRS advisory, accounting advisory, IFRS technical, "
            "financial disclosure review, tagging guide, "
            "IFRS mapping, standard interpretation, advisory services"
        ),
        "Taxonomy Maintenance and Updates": (
            "taxonomy maintenance, annual update, IFRS baseline update, "
            "regulatory change, schema revision, post-deployment support, "
            "taxonomy update service, version update, maintenance contract"
        ),
        "Client Engagement and Feedback Management": (
            "client engagement, steering committee, working group, "
            "stakeholder feedback, project governance, milestone review, "
            "client communication, feedback tracking, approval register"
        ),
        "Regulatory Reporting Consulting": (
            "regulatory consulting, advisory, benchmarking, "
            "international best practice, implementation roadmap, "
            "XBRL adoption, feasibility study, regulatory modernisation"
        ),
    }

    def _load_document(self, file_path: str, file_type: FileType) -> List[Document]:
        """Load document based on file type"""
        try:
            if file_type == FileType.PDF:
                loader = PyPDFLoader(file_path)
            elif file_type == FileType.TXT:
                loader = TextLoader(file_path, encoding="utf-8")
            elif file_type == FileType.CSV:
                # Use enriched loader instead of plain CSVLoader so capability
                # rows have enough semantic content for vector similarity matching.
                return self._load_enriched_csv(file_path)
            elif file_type in [FileType.DOC, FileType.DOCX]:
                loader = Docx2txtLoader(file_path)
            elif file_type in [FileType.PPT, FileType.PPTX]:
                loader = UnstructuredPowerPointLoader(file_path)
            elif file_type == FileType.XLSX:
                import openpyxl
                wb = openpyxl.load_workbook(file_path, data_only=True)
                docs = []
                for sheet in wb.worksheets:
                    rows = list(sheet.iter_rows(values_only=True))
                    if not rows:
                        continue
                    header_row_idx = 0
                    for idx, r in enumerate(rows):
                        if any(c is not None for c in r):
                            header_row_idx = idx
                            break
                    headers = [str(c) if c is not None else f"Column{i}" for i, c in enumerate(rows[header_row_idx])]
                    for r in rows[header_row_idx+1:]:
                        if not any(c is not None for c in r):
                            continue
                        row_str = []
                        for h, val in zip(headers, r):
                            if val is not None:
                                row_str.append(f"{h}: {val}")
                        content = "\n".join(row_str)
                        docs.append(Document(page_content=content, metadata={"source": file_path}))
                return docs
            else:
                raise ValueError(f"Unsupported file type: {file_type}")
            return loader.load()
        except Exception as e:
            logger.error(f"Error loading document {file_path}: {e}")
            raise

    def _load_enriched_csv(self, file_path: str) -> List[Document]:
        """Load a capability CSV and enrich each row into a detailed capability
        statement that is semantically rich enough for vector similarity matching.

        The plain CSVLoader produces terse one-liners like:
            'ERP Implementation deployment for client'
        which share almost no vocabulary with specific RFP requirements such as
        'Multi-tenant role-based access control with Active Directory integration'.
        This method expands each row using domain-specific keyword templates.
        """
        import csv
        docs: List[Document] = []
        try:
            with open(file_path, newline="", encoding="utf-8-sig") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    cap_id = (row.get("Cap ID") or "").strip()
                    domain = (row.get("Domain") or "").strip()
                    summary = (row.get("Project Summary") or "").strip()
                    cert = (row.get("Certification") or "N/A").strip()
                    year = (row.get("Year Completed") or "").strip()
                    value = (row.get("Contract Value") or "").strip()
                    duration = (row.get("Duration (months)") or "").strip()
                    client = (row.get("Client Type") or "").strip()

                    if not cap_id:
                        continue

                    keywords = self._DOMAIN_KEYWORDS.get(domain, domain)
                    cert_text = (
                        f"Holds {cert} certification." if cert and cert != "N/A" else ""
                    )
                    client_text = (
                        f"Delivered for a {client} client." if client else ""
                    )
                    value_text = (
                        f"Contract value: {value}." if value else ""
                    )
                    duration_text = (
                        f"Project duration: {duration} months." if duration else ""
                    )

                    # Build a descriptive capability statement
                    content = (
                        f"Capability: {cap_id} — {domain}\n"
                        f"Summary: {summary}\n"
                        f"Domain expertise: {keywords}\n"
                        f"Year completed: {year}. {value_text} {duration_text} "
                        f"{client_text} {cert_text}"
                    ).strip()

                    docs.append(Document(
                        page_content=content,
                        metadata={
                            "source": file_path,
                            "cap_id": cap_id,
                            "domain": domain,
                            "certification": cert,
                            "year": year,
                            "client_type": client,
                        },
                    ))
        except Exception as e:
            logger.error(f"Error loading enriched CSV {file_path}: {e}")
            raise

        logger.info(f"Loaded {len(docs)} enriched capability documents from {file_path}")
        return docs


    def _get_vector_store(self, namespace: str) -> PineconeVectorStore:
        """Return a vector store bound to the given namespace within the shared index."""
        index_name = self._get_index_name()
        index = self.pc.Index(index_name)
        return PineconeVectorStore(
            index=index,
            embedding=self.embeddings,
            text_key="text",
            namespace=namespace,
        )

    async def add_document(
        self,
        file_path: str,
        filename: str,
        file_type: FileType,
        namespace: str,
        document_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Add document to vector store"""
        logger.info(f"Starting document addition for namespace '{namespace}', file '{filename}'")
        await self.initialize()
        vector_store = self._get_vector_store(namespace)
        doc_id = document_id or Path(filename).stem

        documents = self._load_document(file_path, file_type)
        chunks = self._chunk_documents_for_storage(documents, namespace)
        for i, chunk in enumerate(chunks):
            chunk.metadata.update(
                {
                    "document_id": doc_id,
                    "source_file": filename,
                    "chunk_index": i,
                    "namespace": namespace,
                }
            )

        logger.info(f"Adding {len(chunks)} chunks to Pinecone index in namespace '{namespace}'")
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            lambda: vector_store.add_texts(
                texts=[chunk.page_content for chunk in chunks],
                metadatas=[chunk.metadata for chunk in chunks],
                ids=[f"{doc_id}-{i}" for i in range(len(chunks))],
                namespace=namespace,
            ),
        )
        logger.info(f"✅ Successfully added {len(chunks)} chunks from {filename} to namespace {namespace}")
        return {
            "document_id": doc_id,
            "filename": filename,
            "chunk_count": len(chunks),
            "status": "success",
            "namespace": namespace,
        }

    def _chunk_documents_for_storage(
        self, documents: List[Document], namespace: str
    ) -> List[Document]:
        """Store tender PDFs page-by-page so requirement tables stay retrievable.

        PyPDFLoader returns one Document per page with page metadata. For tender
        namespaces, preserve those pages as the database chunks instead of
        splitting them by character count. Capability library records and other
        knowledge-base uploads still use the text splitter.
        """
        if namespace.startswith("tender_") and any(
            doc.metadata.get("page") is not None for doc in documents
        ):
            page_docs = [
                Document(
                    page_content=doc.page_content,
                    metadata={**doc.metadata, "chunk_type": "page"},
                )
                for doc in documents
                if doc.page_content.strip()
            ]
            return page_docs
        return self.text_splitter.split_documents(documents)

    async def search_knowledge_base(self, search_query: SearchQuery, namespace: str) -> SearchResponse:
        """Search the knowledge base"""
        logger.info(f"KB search for namespace '{namespace}' with query '{search_query.query}'")
        await self.initialize()
        vector_store = self._get_vector_store(namespace)

        loop = asyncio.get_event_loop()
        results = await loop.run_in_executor(
            None,
            lambda: vector_store.similarity_search_with_score(
                search_query.query,
                k=search_query.top_k,
                namespace=namespace,
            ),
        )
        search_results = [
            {"content": doc.page_content, "metadata": doc.metadata, "score": float(score)}
            for doc, score in results
        ]
        return SearchResponse(query=search_query.query, results=search_results, total_results=len(search_results))

    async def get_knowledge_base_info(self, namespace: str) -> KnowledgeBaseInfo:
        """Get information about the knowledge base"""
        await self.initialize()
        index_name = self._get_index_name()
        loop = asyncio.get_event_loop()
        existing_indexes = await loop.run_in_executor(
            None, lambda: [idx["name"] for idx in self.pc.list_indexes()]
        )

        if index_name not in existing_indexes:
            return KnowledgeBaseInfo(total_documents=0, total_chunks=0, status="index_not_found")

        index = self.pc.Index(index_name)
        stats = await loop.run_in_executor(None, index.describe_index_stats)

        vector_count = 0
        if stats.namespaces and namespace in stats.namespaces:
            vector_count = stats.namespaces[namespace].vector_count

        estimated_docs = 1 if vector_count > 0 else 0

        return KnowledgeBaseInfo(
            total_documents=estimated_docs,
            total_chunks=vector_count,
            status="active" if vector_count > 0 else "empty",
        )

    async def get_retriever(self, namespace: str) -> Optional[VectorStore]:
        """Get a retriever for the specified namespace"""
        if not namespace:
            logger.warning("get_retriever called with no namespace.")
            return None
        try:
            vector_store = self._get_vector_store(namespace)
            return vector_store.as_retriever(
                search_type="similarity",
                search_kwargs={"k": settings.retrieval_k, "namespace": namespace},
            )
        except Exception as e:
            logger.error(f"Failed to get retriever for namespace '{namespace}': {e}")
            return None

    async def clear_knowledge_base(self, namespace: Optional[str]) -> Dict[str, Any]:
        """Clear all vectors from a namespace within the shared index"""
        await self.initialize()
        index_name = self._get_index_name()
        loop = asyncio.get_event_loop()
        existing_indexes = await loop.run_in_executor(
            None, lambda: [idx["name"] for idx in self.pc.list_indexes()]
        )

        if index_name in existing_indexes:
            index = self.pc.Index(index_name)
            await loop.run_in_executor(None, lambda: index.delete(delete_all=True, namespace=namespace))
            logger.info(f"Cleared knowledge base for namespace '{namespace}' in index '{index_name}'")

        return {"status": "success", "message": f"Knowledge base for namespace '{namespace}' cleared."}

    async def delete_document(self, namespace: str, document_id: str) -> Dict[str, Any]:
        """Delete all vectors associated with one capability document."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            lambda: index.delete(
                filter={"document_id": {"$eq": document_id}},
                namespace=namespace,
            ),
        )
        return {"status": "success", "document_id": document_id, "namespace": namespace}

    @staticmethod
    def _sentinel_vector() -> List[float]:
        """Return a valid non-zero sentinel vector for Pinecone upsert/query.

        Pinecone rejects all-zero dense vectors. We use 1.0 at index 0
        so the vector is guaranteed to be non-zero and avoids being rounded
        to zero by any float16 or quantized representation on Pinecone's server.
        """
        v = [0.0] * settings.embedding_dimensions
        v[0] = 1.0
        return v

    async def get_namespace_chunks(self, namespace: str, limit: int = 100) -> List[Dict[str, Any]]:
        """Return chunk metadata/content from a namespace for extraction."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(
            None,
            lambda: index.query(
                vector=self._sentinel_vector(),
                top_k=limit,
                namespace=namespace,
                include_metadata=True,
            ),
        )
        matches = response.get("matches", []) if isinstance(response, dict) else response.matches
        chunks: List[Dict[str, Any]] = []
        for match in matches:
            metadata = match.get("metadata", {}) if isinstance(match, dict) else (match.metadata or {})
            if metadata.get("record_type") == "extraction_result":
                continue
            text = metadata.get("text") or metadata.get("page_content") or ""
            if text:
                chunks.append({"text": text, "metadata": metadata})
        return sorted(chunks, key=lambda item: int(item["metadata"].get("chunk_index", 0)))

    async def save_extraction_result(self, namespace: str, extraction: Dict[str, Any]) -> None:
        """Persist one JSON extraction record as Pinecone metadata.

        Uses a sentinel vector with a single non-zero component because
        Pinecone rejects all-zero dense vectors during upsert.
        """
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            lambda: index.upsert(
                vectors=[
                    {
                        "id": EXTRACTION_SENTINEL_ID,
                        "values": self._sentinel_vector(),
                        "metadata": {
                            "record_type": "extraction_result",
                            "tender_id": extraction.get("tender_id") or "",
                            "user_id": extraction.get("user_id") or "",
                            "title": extraction.get("title") or "",
                            "issuing_org": extraction.get("issuing_org") or "",
                            "submission_deadline": extraction.get("submission_deadline") or "",
                            "domain": extraction.get("domain") or "",
                            "uploaded_at": extraction.get("uploaded_at") or "",
                            "extraction_result": json.dumps(extraction),
                        },
                    }
                ],
                namespace=namespace,
            ),
        )

    async def get_extraction_result(self, namespace: str) -> Optional[Dict[str, Any]]:
        """Fetch a persisted extraction result from a tender namespace."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(
            None,
            lambda: index.fetch(ids=[EXTRACTION_SENTINEL_ID], namespace=namespace),
        )
        vectors = response.get("vectors", {}) if isinstance(response, dict) else response.vectors
        record = vectors.get(EXTRACTION_SENTINEL_ID) if vectors else None
        if not record:
            return None
        metadata = record.get("metadata", {}) if isinstance(record, dict) else (record.metadata or {})
        raw = metadata.get("extraction_result")
        if not raw:
            return None
        return json.loads(raw) if isinstance(raw, str) else raw

    async def get_tender_artifacts(self, namespace: str) -> Dict[str, Optional[Dict[str, Any]]]:
        """Fetch extraction, compliance, score, and proposal metadata in one Pinecone call."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        ids = [
            EXTRACTION_SENTINEL_ID,
            COMPLIANCE_SENTINEL_ID,
            WIN_SCORE_SENTINEL_ID,
            PROPOSAL_SENTINEL_ID,
        ]
        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(
            None,
            lambda: index.fetch(ids=ids, namespace=namespace),
        )
        vectors = response.get("vectors", {}) if isinstance(response, dict) else response.vectors

        def load_record(record_id: str, metadata_key: str) -> Optional[Dict[str, Any]]:
            record = vectors.get(record_id) if vectors else None
            if not record:
                return None
            metadata = record.get("metadata", {}) if isinstance(record, dict) else (record.metadata or {})
            raw = metadata.get(metadata_key)
            if not raw:
                return None
            return json.loads(raw) if isinstance(raw, str) else raw

        return {
            "tender": load_record(EXTRACTION_SENTINEL_ID, "extraction_result"),
            "compliance": load_record(COMPLIANCE_SENTINEL_ID, "compliance_result"),
            "score": load_record(WIN_SCORE_SENTINEL_ID, "win_score"),
            "proposal": load_record(PROPOSAL_SENTINEL_ID, "proposal_sections"),
        }

    async def query_by_vector(
        self,
        vector: List[float],
        namespace: str,
        top_k: int = 5,
    ) -> List[Dict[str, Any]]:
        """Query Pinecone directly with an embedding vector."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(
            None,
            lambda: index.query(
                vector=vector,
                top_k=top_k,
                namespace=namespace,
                include_metadata=True,
            ),
        )
        matches = response.get("matches", []) if isinstance(response, dict) else response.matches
        results: List[Dict[str, Any]] = []
        for match in matches:
            metadata = match.get("metadata", {}) if isinstance(match, dict) else (match.metadata or {})
            score = match.get("score", 0.0) if isinstance(match, dict) else getattr(match, "score", 0.0)
            text = metadata.get("text") or metadata.get("page_content") or ""
            if text:
                results.append({"content": text, "metadata": metadata, "score": float(score or 0.0)})
        return results

    async def save_compliance_result(self, namespace: str, compliance: Dict[str, Any]) -> None:
        """Persist compliance result as a Pinecone metadata blob."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            lambda: index.upsert(
                vectors=[
                    {
                        "id": COMPLIANCE_SENTINEL_ID,
                        "values": self._sentinel_vector(),
                        "metadata": {
                            "record_type": "compliance_result",
                            "tender_id": compliance.get("tender_id") or "",
                            "checked_at": compliance.get("checked_at") or "",
                            "compliance_result": json.dumps(compliance),
                        },
                    }
                ],
                namespace=namespace,
            ),
        )

    async def get_compliance_result(self, namespace: str) -> Optional[Dict[str, Any]]:
        """Fetch a cached compliance result from a tender namespace."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(
            None,
            lambda: index.fetch(ids=[COMPLIANCE_SENTINEL_ID], namespace=namespace),
        )
        vectors = response.get("vectors", {}) if isinstance(response, dict) else response.vectors
        record = vectors.get(COMPLIANCE_SENTINEL_ID) if vectors else None
        if not record:
            return None
        metadata = record.get("metadata", {}) if isinstance(record, dict) else (record.metadata or {})
        raw = metadata.get("compliance_result")
        if not raw:
            return None
        return json.loads(raw) if isinstance(raw, str) else raw

    async def save_win_score(self, namespace: str, win_score: Dict[str, Any]) -> None:
        """Persist win score as a Pinecone metadata blob."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            lambda: index.upsert(
                vectors=[
                    {
                        "id": WIN_SCORE_SENTINEL_ID,
                        "values": self._sentinel_vector(),
                        "metadata": {
                            "record_type": "win_score",
                            "tender_id": win_score.get("tender_id") or "",
                            "scored_at": win_score.get("scored_at") or "",
                            "win_score": json.dumps(win_score),
                        },
                    }
                ],
                namespace=namespace,
            ),
        )

    async def get_win_score(self, namespace: str) -> Optional[Dict[str, Any]]:
        """Fetch a cached win score from a tender namespace."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(
            None,
            lambda: index.fetch(ids=[WIN_SCORE_SENTINEL_ID], namespace=namespace),
        )
        vectors = response.get("vectors", {}) if isinstance(response, dict) else response.vectors
        record = vectors.get(WIN_SCORE_SENTINEL_ID) if vectors else None
        if not record:
            return None
        metadata = record.get("metadata", {}) if isinstance(record, dict) else (record.metadata or {})
        raw = metadata.get("win_score")
        if not raw:
            return None
        return json.loads(raw) if isinstance(raw, str) else raw

    async def save_proposal_result(self, namespace: str, proposal: Dict[str, Any]) -> None:
        """Persist proposal sections as a Pinecone metadata blob."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            lambda: index.upsert(
                vectors=[
                    {
                        "id": PROPOSAL_SENTINEL_ID,
                        "values": self._sentinel_vector(),
                        "metadata": {
                            "record_type": "proposal_sections",
                            "tender_id": proposal.get("tender_id") or "",
                            "generated_at": proposal.get("generated_at") or "",
                            "proposal_sections": json.dumps(proposal),
                        },
                    }
                ],
                namespace=namespace,
            ),
        )

    async def get_proposal_result(self, namespace: str) -> Optional[Dict[str, Any]]:
        """Fetch cached proposal sections from a tender namespace."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(
            None,
            lambda: index.fetch(ids=[PROPOSAL_SENTINEL_ID], namespace=namespace),
        )
        vectors = response.get("vectors", {}) if isinstance(response, dict) else response.vectors
        record = vectors.get(PROPOSAL_SENTINEL_ID) if vectors else None
        if not record:
            return None
        metadata = record.get("metadata", {}) if isinstance(record, dict) else (record.metadata or {})
        raw = metadata.get("proposal_sections")
        if not raw:
            return None
        return json.loads(raw) if isinstance(raw, str) else raw

    async def list_tender_extractions(self, user_id: str) -> List[Dict[str, Any]]:
        """List persisted tender extraction records for a user."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        stats = await loop.run_in_executor(None, index.describe_index_stats)
        namespaces = getattr(stats, "namespaces", None) or stats.get("namespaces", {})
        tender_namespaces: List[str] = []
        for namespace in namespaces:
            if not str(namespace).startswith("tender_"):
                continue
            tender_namespaces.append(str(namespace))
        fetches = await asyncio.gather(
            *(self.get_extraction_result(namespace) for namespace in tender_namespaces),
            return_exceptions=True,
        )
        records: List[Dict[str, Any]] = [
            extraction
            for extraction in fetches
            if isinstance(extraction, dict) and extraction.get("user_id") == user_id
        ]
        return sorted(records, key=lambda item: item.get("uploaded_at") or "", reverse=True)

    async def list_tender_workspaces(self, user_id: str) -> List[Dict[str, Any]]:
        """List persisted tender workspace artifacts for a user."""
        await self.initialize()
        index = self.pc.Index(self._get_index_name())
        loop = asyncio.get_event_loop()
        stats = await loop.run_in_executor(None, index.describe_index_stats)
        namespaces = getattr(stats, "namespaces", None) or stats.get("namespaces", {})
        tender_namespaces: List[str] = []
        for namespace in namespaces:
            if not str(namespace).startswith("tender_"):
                continue
            tender_namespaces.append(str(namespace))
        fetches = await asyncio.gather(
            *(self.get_tender_artifacts(namespace) for namespace in tender_namespaces),
            return_exceptions=True,
        )
        workspaces: List[Dict[str, Any]] = []
        for workspace in fetches:
            if isinstance(workspace, dict) and workspace.get("tender"):
                tender = workspace["tender"]
                if tender.get("user_id") == user_id:
                    workspaces.append(workspace)
        return sorted(workspaces, key=lambda item: item["tender"].get("uploaded_at") or "", reverse=True)

    async def get_relevant_context(self, query: str, namespace: str, k: int = 3) -> List[str]:
        """Get relevant context for RAG"""
        try:
            search_query = SearchQuery(query=query, top_k=k)
            response = await self.search_knowledge_base(search_query, namespace)
            return [result.content for result in response.results]
        except Exception as e:
            logger.error(f"Error getting relevant context: {e}")
            return []


# Global service instance
_vector_service: Optional[VectorStoreService] = None


async def get_vector_service() -> VectorStoreService:
    """Get or create global vector service instance"""
    global _vector_service
    if _vector_service is None:
        _vector_service = VectorStoreService()
        await _vector_service.initialize()
    return _vector_service
