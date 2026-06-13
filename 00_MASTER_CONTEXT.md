# BidFlow — Master Agent Context
# Paste this block at the START of every new agent session (Codex / Antigravity / Cursor)

---

## What we are building

**BidFlow** — an AI-Powered Bid & Proposal Response Engine.

Target users: bid managers at companies that respond to government and enterprise procurement tenders (RFPs, RFQs). These professionals spend 60–80% of their time doing manual work: reading 50–500 page tender documents, extracting compliance requirements, cross-referencing company capabilities, writing proposals. BidFlow automates that entire pipeline.

---

## Tech stack (non-negotiable)

### Monorepo layout
```
bidflow/
├── web/          # Next.js 14 (App Router), Tailwind CSS, shadcn/ui
├── mobile/       # Expo (React Native), NativeWind
└── backend/      # FastAPI (Python) — the existing RAG backend, migrated
```

### Backend
- **Framework:** FastAPI (Python 3.12)
- **LLM:** OpenAI `gpt-4o-mini` (primary), fallback to second API key for heavy generation
- **Embeddings:** OpenAI `text-embedding-3-small`
- **Vector store:** Pinecone — ONE shared index named `bid-engine`, namespaces per tender ID
- **LangChain:** Already integrated — `langchain==0.1.16`, `langchain-openai`, `langchain-pinecone`
- **Auth:** Firebase Authentication (token verification in FastAPI middleware)
- **No database other than Pinecone** — all structured state stored as JSON in Pinecone metadata or returned from LLM calls and held in frontend state

### Web frontend
- **Framework:** Next.js 14 with App Router
- **Styling:** Tailwind CSS + shadcn/ui components
- **Auth:** Firebase Auth (client SDK) — email/password + Google Sign-In
- **State:** React Context or Zustand (minimal)
- **API layer:** Single `lib/api.ts` file — all backend calls go through here

### Mobile frontend
- **Framework:** Expo (managed workflow)
- **Styling:** NativeWind (Tailwind syntax for React Native)
- **Auth:** Firebase Auth (Expo Firebase SDK)
- **Shares:** Same `lib/api.ts` interface — same backend endpoints

---

## Existing backend codebase (already written — do NOT rewrite from scratch)

```
backend/
├── main.py                          # FastAPI app entry point — NEEDS CLEANUP
├── requirements.txt
├── Procfile
├── chatbot/
│   ├── api/
│   │   ├── documents.py             # POST /rag/knowledge-base/upload — KEEP AS-IS
│   │   └── knowledge_base.py        # GET/DELETE /rag/knowledge-base/* — KEEP AS-IS
│   ├── core/
│   │   └── config.py                # Pydantic settings — MINOR ADDITIONS ONLY
│   ├── models/
│   │   └── api_models.py            # Pydantic models — EXTEND, do not replace
│   ├── services/
│   │   ├── vector_service.py        # Pinecone RAG — MODIFY index strategy only
│   │   ├── llm_service.py           # LLM pool + RAG chain — KEEP, upgrade model
│   │   └── chat_service.py          # Chat orchestration — REFOCUS for tenders
│   └── utils/
│       └── performance_optimizations.py  # ResponseCache — REMOVE
```

### Key patterns already established (preserve these)
- `VectorStoreService` uses `namespace=group_id` for Pinecone isolation — rename `group_id` → `tender_id` throughout
- `LLMService` has connection pool, retry logic, history-aware RAG chain — keep all of it
- `get_vector_service()` and `get_llm_service()` are async singleton getters — follow this pattern for new services
- Document upload → chunk (1000 tokens, 200 overlap) → embed → Pinecone — this pipeline is complete

---

## What is being REMOVED from the existing backend

Remove ALL of the following — they are chat-app features with no place in BidFlow:
- Firebase Admin SDK import and `get_firestore_client()`
- `check_and_increment_usage()` and daily limit logic
- `store_bot_message_in_firestore()`
- `BOT_KEYWORDS`, `detect_bot_mention()`, `extract_query_from_mention()`
- `ResponseCache` and `app.state.chat_sessions`
- `chat_serviceAccountKey.json`
- `performance_optimizations.py` (entire file)
- `/chat` POST endpoint
- `/rag` POST endpoint (will be replaced by structured tender endpoints)

---

## New backend structure (target)

```
backend/
├── main.py                          # Cleaned — only BidFlow routers
├── middleware/
│   └── auth.py                      # Firebase token verification
├── chatbot/
│   ├── api/
│   │   ├── documents.py             # KEEP — capability library upload
│   │   ├── knowledge_base.py        # KEEP — capability library management
│   │   └── tender.py                # NEW — all tender-specific routes
│   ├── core/
│   │   └── config.py                # Add: FIREBASE_PROJECT_ID env var
│   ├── models/
│   │   └── api_models.py            # Extend with Tender, Compliance, Score models
│   └── services/
│       ├── vector_service.py        # Modified: single index, namespaces
│       ├── llm_service.py           # Modified: gpt-4o-mini, better prompts
│       ├── chat_service.py          # Modified: tender query focus
│       ├── extraction_service.py    # NEW — NER extraction from tender docs
│       ├── compliance_service.py    # NEW — requirement vs capability matching
│       ├── scoring_service.py       # NEW — win probability + GO/NO-GO
│       └── proposal_service.py      # NEW — section-by-section draft generation
```

---

## Core data concepts

### Tender
A single RFP/RFQ/Tender document uploaded by a user. Identified by `tender_id` (UUID). Has its own Pinecone namespace (`namespace=tender_id`) for vector storage.

### Capability Library
The company's knowledge base — past project summaries, certifications, CVs, case studies. Stored in a separate Pinecone namespace (`namespace=capability-library`). Shared across all tenders. Uploaded once, reused for every compliance check.

### Extraction Result
Structured JSON extracted from a tender document via LLM:
```json
{
  "tender_id": "uuid",
  "title": "...",
  "issuing_org": "...",
  "submission_deadline": "2025-03-15",
  "budget_min": 500000,
  "budget_max": 1000000,
  "currency": "PKR",
  "domain": "IT Services",
  "mandatory_requirements": [
    { "id": "req-001", "text": "...", "category": "technical" }
  ],
  "evaluation_criteria": [
    { "criterion": "Technical approach", "weight": 40 }
  ],
  "sla_requirements": ["99.9% uptime", "4-hour response time"],
  "qa_sections": [
    { "section_id": "sec-001", "question": "Describe your technical approach..." }
  ],
  "kpis": ["Response time < 4h", "Availability > 99.9%"]
}
```

### Compliance Item
```json
{
  "requirement_id": "req-001",
  "requirement_text": "...",
  "status": "PASS" | "FAIL" | "PARTIAL",
  "evidence": "...",
  "source_doc": "company_profile.pdf",
  "confidence": 0.87
}
```

### Win Score
```json
{
  "tender_id": "uuid",
  "overall_score": 72,
  "decision": "GO" | "NO-GO",
  "factors": {
    "mandatory_requirements_met": 85,
    "budget_alignment": 70,
    "domain_win_rate": 60,
    "deadline_feasibility": 90,
    "capability_coverage": 75
  },
  "reasoning": "..."
}
```

### Proposal Section
```json
{
  "section_id": "sec-001",
  "question": "...",
  "draft": "...",
  "evidence_used": ["project_summary_xyz.pdf"],
  "is_edited": false,
  "last_edited_at": null
}
```

---

## API design principles

All endpoints:
- Prefix: `/api/v1/`
- Auth: `Authorization: Bearer <firebase_id_token>` header on all routes except `/health`
- Response envelope: `{ "success": true, "data": {...} }` or `{ "success": false, "error": "..." }`
- All IDs are UUIDs
- CORS: allow `*` for hackathon, tighten later

Tender namespace in Pinecone: `tender_{tender_id}`
Capability library namespace: `capability_library`

---

## Environment variables required

```env
# OpenAI
OPENAI_API_KEY=sk-...
OPENAI_API_KEY_2=sk-...        # optional second key for proposal generation

# Pinecone
PINECONE_API_KEY=...
PINECONE_INDEX_NAME=bid-engine
PINECONE_CLOUD=aws
PINECONE_REGION=us-east-1

# Firebase (backend auth verification only)
FIREBASE_PROJECT_ID=your-project-id

# App
ENVIRONMENT=development
```

---

## Shared API client (`lib/api.ts`) — interface contract

All web and mobile frontend code calls the backend ONLY through this file. Never call `fetch` directly in a component.

```typescript
// Base URL switches by environment
const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'

// Auth token injected automatically from Firebase currentUser
async function apiFetch(path: string, options?: RequestInit) {
  const token = await getCurrentUserToken()  // Firebase getIdToken()
  return fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...options?.headers,
    }
  })
}
```

---

## Features / Deliverables (build in this order)

| # | Feature | Description |
|---|---------|-------------|
| F0 | RAG Backend Migration | Clean existing backend, fix Pinecone, add auth middleware |
| F1 | Authentication | Firebase Auth — signup, login, Google SSO, protected routes |
| F2 | Capability Library | Upload company docs, manage the knowledge base |
| F3 | Tender Ingestion | Upload RFP/tender, extract structured data via LLM |
| F4 | Compliance Checker | Match requirements against capability library, PASS/FAIL checklist |
| F5 | Win Probability | Score the bid, GO/NO-GO dashboard |
| F6 | Proposal Generator | AI-drafted section responses, editable by manager |
| F7 | Workspace & Export | Per-tender workspace UI, export proposal to DOCX/PDF |

---

## Code style rules

- Python: async everywhere, type hints on all functions, Pydantic models for all request/response bodies
- TypeScript: strict mode, no `any`, interfaces over types for API shapes
- Components: functional only, no class components
- File naming: `snake_case.py` backend, `kebab-case.tsx` frontend
- Never hardcode API URLs — always use environment variables
- Every new backend service follows the singleton async getter pattern already in the codebase

---

## What "done" means for every feature

A feature is complete when:
1. Backend endpoint returns correct data for happy path
2. Backend returns proper error responses for edge cases
3. Web UI renders the feature correctly on desktop
4. All API calls go through `lib/api.ts`
5. Firebase auth token is verified on every protected route
6. No TypeScript errors, no Python import errors
