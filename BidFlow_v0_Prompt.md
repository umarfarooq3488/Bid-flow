# BidFlow — Full Frontend Build Prompt for v0

---

## What You Are Building

**BidFlow** is an AI-Powered Bid & Proposal Response Engine for professional bid managers. Users upload government/enterprise RFP/tender documents (50–500 pages), and BidFlow automates: extraction of requirements, compliance checking, win probability scoring, and AI-drafted proposal generation.

Build the **complete Next.js 14 (App Router) web frontend** for BidFlow — all screens, all features (F1 through F7), production-quality UI. The backend is already built; you are wiring the frontend to it.

---

## Tech Stack (Non-Negotiable)

- **Framework:** Next.js 14 with App Router (`app/` directory)
- **Styling:** Tailwind CSS + shadcn/ui components
- **Auth:** Firebase Auth (client SDK) — email/password + Google Sign-In
- **State:** Zustand (minimal, only where needed)
- **API layer:** All backend calls go ONLY through `lib/api.ts` — never call `fetch` directly in a component
- **TypeScript:** Strict mode, no `any`, interfaces over types for all API shapes
- **File naming:** `kebab-case.tsx` for all components and pages

---

## Color Theme & Design System

Use this exact design token system throughout every screen:

```
PRIMARY PALETTE
--color-brand-dark:     #0F1629   /* Near-navy, main backgrounds */
--color-brand-mid:      #1A2744   /* Sidebar, card surfaces */
--color-brand-surface:  #1E2F52   /* Elevated cards, modals */
--color-brand-accent:   #3B7BF6   /* Primary CTA buttons, active states, links */
--color-brand-accent2:  #6C4FF6   /* Secondary accent, gradients */

SEMANTIC COLORS
--color-success:        #22C55E   /* PASS status, GO decision */
--color-warning:        #F59E0B   /* PARTIAL status, cautions */
--color-danger:         #EF4444   /* FAIL status, NO-GO decision */
--color-info:           #38BDF8   /* Info badges, neutral highlights */

TEXT
--color-text-primary:   #F0F4FF   /* Main body text on dark bg */
--color-text-secondary: #94A3B8   /* Subtext, labels, meta */
--color-text-muted:     #4A5568   /* Disabled, placeholder */

BORDERS & DIVIDERS
--color-border:         #2A3A60   /* Card borders, dividers */
--color-border-subtle:  #1E2D4A   /* Subtle separators */

GRADIENTS (for hero areas, cards)
  Accent gradient: linear-gradient(135deg, #3B7BF6 0%, #6C4FF6 100%)
  Dark gradient:   linear-gradient(180deg, #0F1629 0%, #1A2744 100%)
```

**Typography:**
- Display/headings: `Inter` (700–800 weight), tight tracking
- Body: `Inter` (400–500 weight)
- Monospace/data: `JetBrains Mono` (scores, IDs, code values)

**Design Language:**
- Dark navy base with electric blue/violet accents
- Rounded cards (`rounded-xl`) with `border border-[--color-border]`
- Glassy elevated surfaces: `bg-[#1E2F52]/80 backdrop-blur-md`
- Subtle glow on CTAs: `shadow-[0_0_24px_rgba(59,123,246,0.3)]`
- Sidebar navigation, not top nav
- Status badges: pill-shaped with colored dot + label
- All tables use striped rows with hover highlight

---

## Critical Rule: No Hardcoded Data in Components

**DO NOT hardcode any mock/dummy data directly inside React components or pages.**

Instead, create a single file: `lib/mock-data.ts`

This file exports all dummy data used during development. Every component imports from this file when the real API is not yet wired. When the backend is connected, the developer simply deletes `lib/mock-data.ts` and replaces the imports with real `lib/api.ts` calls.

The mock data file should export typed objects matching the exact API response shapes defined in this prompt.

---

## API Layer: `lib/api.ts`

Create this file with the complete API client. All functions must be async, typed, and return the real response shape.

```typescript
// lib/api.ts

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'

async function apiFetch(path: string, options?: RequestInit) {
  const { getAuth } = await import('firebase/auth')
  const auth = getAuth()
  const user = auth.currentUser
  const token = user ? await user.getIdToken() : ''
  
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...options?.headers,
    },
  })
  
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Request failed' }))
    throw new Error(err.error || 'Request failed')
  }
  
  return res.json()
}
```

Implement these API functions in `lib/api.ts`:

### F2 — Capability Library
```
POST   /api/v1/knowledge-base/upload          uploadCapabilityDoc(file: File)
GET    /api/v1/knowledge-base/documents        listCapabilityDocs()
DELETE /api/v1/knowledge-base/documents/:id    deleteCapabilityDoc(id: string)
```

### F3 — Tender Ingestion
```
POST   /api/v1/tenders/upload                 uploadTender(file: File)
GET    /api/v1/tenders                         listTenders()
GET    /api/v1/tenders/:tenderId               getTender(tenderId: string)
GET    /api/v1/tenders/:tenderId/extraction    getTenderExtraction(tenderId: string)
DELETE /api/v1/tenders/:tenderId               deleteTender(tenderId: string)
```

### F4 — Compliance Checker
```
POST   /api/v1/tenders/:tenderId/compliance/run   runComplianceCheck(tenderId: string)
GET    /api/v1/tenders/:tenderId/compliance        getComplianceReport(tenderId: string)
```

### F5 — Win Probability
```
POST   /api/v1/tenders/:tenderId/score/run    runScoring(tenderId: string)
GET    /api/v1/tenders/:tenderId/score         getWinScore(tenderId: string)
```

### F6 — Proposal Generator
```
POST   /api/v1/tenders/:tenderId/proposal/generate         generateProposal(tenderId: string)
GET    /api/v1/tenders/:tenderId/proposal                   getProposal(tenderId: string)
PATCH  /api/v1/tenders/:tenderId/proposal/sections/:sectionId  updateProposalSection(tenderId, sectionId, draft: string)
```

### F7 — Export
```
POST   /api/v1/tenders/:tenderId/proposal/export/docx   exportToDocx(tenderId: string) → Blob
POST   /api/v1/tenders/:tenderId/proposal/export/pdf    exportToPdf(tenderId: string) → Blob
```

---

## TypeScript Interfaces

Define these in `lib/types.ts`:

```typescript
// lib/types.ts

export interface CapabilityDoc {
  id: string
  filename: string
  uploaded_at: string
  size_bytes: number
  status: 'processing' | 'ready' | 'error'
}

export interface Tender {
  tender_id: string
  filename: string
  uploaded_at: string
  status: 'processing' | 'extracted' | 'scored' | 'proposal_ready'
  title?: string
  issuing_org?: string
  submission_deadline?: string
  domain?: string
}

export interface TenderExtraction {
  tender_id: string
  title: string
  issuing_org: string
  submission_deadline: string
  budget_min: number
  budget_max: number
  currency: string
  domain: string
  mandatory_requirements: Requirement[]
  evaluation_criteria: EvaluationCriterion[]
  sla_requirements: string[]
  qa_sections: QASection[]
  kpis: string[]
}

export interface Requirement {
  id: string
  text: string
  category: 'technical' | 'financial' | 'legal' | 'experience' | 'other'
}

export interface EvaluationCriterion {
  criterion: string
  weight: number
}

export interface QASection {
  section_id: string
  question: string
}

export interface ComplianceItem {
  requirement_id: string
  requirement_text: string
  status: 'PASS' | 'FAIL' | 'PARTIAL'
  evidence: string
  source_doc: string
  confidence: number
}

export interface ComplianceReport {
  tender_id: string
  generated_at: string
  summary: {
    total: number
    passed: number
    failed: number
    partial: number
    pass_rate: number
  }
  items: ComplianceItem[]
}

export interface WinScore {
  tender_id: string
  overall_score: number
  decision: 'GO' | 'NO-GO'
  factors: {
    mandatory_requirements_met: number
    budget_alignment: number
    domain_win_rate: number
    deadline_feasibility: number
    capability_coverage: number
  }
  reasoning: string
}

export interface ProposalSection {
  section_id: string
  question: string
  draft: string
  evidence_used: string[]
  is_edited: boolean
  last_edited_at: string | null
}

export interface Proposal {
  tender_id: string
  generated_at: string
  sections: ProposalSection[]
}
```

---

## Mock Data File

Create `lib/mock-data.ts` with fully-typed exports matching the interfaces above. Populate it with realistic-looking dummy data (use plausible names like "National IT Infrastructure RFP 2025", "Ministry of Finance", realistic PKR budget values, realistic requirement texts like "Vendor must have ISO 27001 certification", etc.). Every page and component should import from here during development.

Example structure:
```typescript
// lib/mock-data.ts
import type { Tender, ComplianceReport, WinScore, Proposal, CapabilityDoc, TenderExtraction } from './types'

export const MOCK_TENDERS: Tender[] = [ ... ]
export const MOCK_CAPABILITY_DOCS: CapabilityDoc[] = [ ... ]
export const MOCK_EXTRACTION: TenderExtraction = { ... }
export const MOCK_COMPLIANCE_REPORT: ComplianceReport = { ... }
export const MOCK_WIN_SCORE: WinScore = { ... }
export const MOCK_PROPOSAL: Proposal = { ... }
```

---

## App Structure

```
app/
├── (auth)/
│   ├── login/page.tsx
│   └── signup/page.tsx
├── (dashboard)/
│   ├── layout.tsx                  ← Sidebar layout wrapper
│   ├── page.tsx                    ← Dashboard home
│   ├── capability-library/
│   │   └── page.tsx
│   ├── tenders/
│   │   ├── page.tsx                ← Tender list
│   │   └── [tenderId]/
│   │       ├── page.tsx            ← Tender workspace (tabbed)
│   │       ├── extraction/page.tsx
│   │       ├── compliance/page.tsx
│   │       ├── score/page.tsx
│   │       └── proposal/page.tsx
components/
├── layout/
│   ├── sidebar.tsx
│   └── topbar.tsx
├── ui/                             ← shadcn/ui components live here
├── tenders/
│   ├── tender-card.tsx
│   ├── tender-upload-modal.tsx
│   └── tender-status-badge.tsx
├── compliance/
│   ├── compliance-table.tsx
│   └── compliance-summary-card.tsx
├── score/
│   ├── win-score-gauge.tsx
│   ├── go-nogo-banner.tsx
│   └── score-factor-bars.tsx
├── proposal/
│   ├── proposal-section-editor.tsx
│   └── proposal-export-buttons.tsx
├── capability/
│   ├── doc-upload-zone.tsx
│   └── doc-list-table.tsx
lib/
├── api.ts
├── types.ts
├── mock-data.ts
└── firebase.ts
```

---

## Screen-by-Screen Specifications

---

### Screen 1: Login Page — `/login`

**Route:** `app/(auth)/login/page.tsx`

**Layout:** Full-screen split. Left half: dark navy (`#0F1629`) with BidFlow logo, tagline "Win more bids. Write less proposals.", and 3 feature bullet points with icons. Right half: white/light card with the login form centered.

**Form elements:**
- Email input
- Password input
- "Sign in" button (accent gradient, full width)
- Divider: "or continue with"
- "Sign in with Google" button (outline style, Google logo)
- Link: "Don't have an account? Sign up"

**Auth behavior:**
- Email/password: `signInWithEmailAndPassword` from Firebase Auth
- Google: `GoogleAuthProvider` + `signInWithPopup`
- On success: redirect to `/` (dashboard)
- On error: show inline error message below form
- Show loading spinner on button while auth is in progress

---

### Screen 2: Signup Page — `/signup`

Mirror of login, with:
- Name, Email, Password, Confirm Password fields
- "Create account" button
- Google sign-up option
- Link back to login

---

### Screen 3: Dashboard Home — `/`

**Left sidebar** (persistent across all dashboard pages):
- BidFlow logo + wordmark at top
- Nav items with icons:
  - Dashboard (home icon)
  - Tenders (document icon)
  - Capability Library (database icon)
  - Settings (gear icon, bottom)
- User avatar + name + "Sign out" at very bottom
- Active item has accent blue left border + subtle bg highlight

**Dashboard content (main area):**

Top row — 4 stat cards:
- Total Tenders (count)
- Active Bids (tenders with status not 'proposal_ready')
- Avg Win Score (mean of all scored tenders)
- Proposals Ready (count with status 'proposal_ready')

Each stat card: dark surface card, large number in `JetBrains Mono`, small label, subtle trend icon.

Middle section — "Recent Tenders" table:
Columns: Title | Issuing Org | Deadline | Domain | Status | Win Score | Actions
- Status column: pill badge (processing=gray, extracted=blue, scored=orange, proposal_ready=green)
- Win Score: colored number (green >70, yellow 50–70, red <50), dash if not yet scored
- Actions: "Open" button

Bottom section — "Capability Library Status" mini-card:
Shows count of uploaded docs, last upload date, and a "Manage Library" button.

---

### Screen 4: Capability Library — `/capability-library`

**Header:** Page title "Capability Library", subtitle "Upload your company's knowledge base — past projects, certifications, CVs, case studies.", and an "Upload Document" button (accent gradient).

**Upload zone (shown in a modal when button clicked):**
- Drag-and-drop zone with dashed border, cloud upload icon
- Accepts: PDF, DOCX, TXT
- File name preview after selection
- "Upload" button
- Calls: `POST /api/v1/knowledge-base/upload`
- Show upload progress bar

**Document list table:**
Columns: Filename | Size | Uploaded At | Status | Actions
- Status badge: processing (spinner + "Processing") or ready (green "Ready") or error (red "Error")
- Actions: Delete button (shows confirmation dialog)
- Empty state: illustration + "No documents yet. Upload your first capability document."
- Calls: `GET /api/v1/knowledge-base/documents` to populate
- Delete calls: `DELETE /api/v1/knowledge-base/documents/:id`

---

### Screen 5: Tender List — `/tenders`

**Header:** "Tenders", subtitle "Manage your RFP and tender documents.", "Upload Tender" button.

**Upload Tender Modal:**
- Drag-and-drop, PDF/DOCX only
- On upload: calls `POST /api/v1/tenders/upload`
- After upload, show progress then redirect to the tender's workspace page

**Tender grid (card layout, not table):**
Each tender card shows:
- Document icon (large, accent color)
- Title (or filename if not yet extracted)
- Issuing org + deadline (if extracted)
- Status badge
- Win score pill (if scored)
- "Open Workspace" button

Empty state: illustration + "No tenders yet. Upload your first RFP to get started."

---

### Screen 6: Tender Workspace — `/tenders/[tenderId]`

This is the main per-tender workspace. It uses a **tabbed layout** inside the dashboard shell.

**Top of page:**
- Back arrow to `/tenders`
- Tender title (large)
- Issuing org, deadline, domain chips
- Status badge
- Action buttons row: "Run Compliance Check", "Score Bid", "Generate Proposal", "Export"

**Tabs:**
1. Overview
2. Extraction
3. Compliance
4. Win Score
5. Proposal

Tab content is rendered below the tab bar. Default tab on load: Overview if not yet extracted, otherwise the most advanced completed tab.

---

#### Tab: Overview

Three-column layout:
- **Left column:** Tender details card (title, org, deadline, budget range, domain, currency, all from extraction)
- **Middle column:** Quick status pipeline — vertical stepper showing: Uploaded → Extracted → Compliance Checked → Scored → Proposal Ready, with each step showing green checkmark if complete or gray if pending
- **Right column:** SLA Requirements list + KPIs list (from extraction)

If extraction not yet done: show a "Processing..." skeleton state with animated shimmer.

---

#### Tab: Extraction — `/tenders/[tenderId]/extraction`

Calls `GET /api/v1/tenders/:tenderId/extraction`

Split into sections:

**Mandatory Requirements table:**
Columns: ID | Category | Requirement Text
- Category badge: color-coded (technical=blue, financial=green, legal=yellow, experience=purple)
- Filterable by category (filter pills above table)

**Evaluation Criteria:**
Horizontal bar chart or progress bar list showing each criterion and its weight percentage. Use accent gradient fills.

**Q&A Sections:**
Accordion list. Each item: section ID badge + question text. Collapsed by default, expand on click.

---

#### Tab: Compliance — `/tenders/[tenderId]/compliance`

Calls `GET /api/v1/tenders/:tenderId/compliance`

**Top summary row — 4 stat cards:**
- Total Requirements
- Passed (green background tint)
- Partial (amber background tint)
- Failed (red background tint)
- Pass Rate % (large circle progress indicator, colored by threshold: green >80%, yellow 60–80%, red <60%)

**"Run Compliance Check" button** if no report yet, or "Re-run" if already run. Calls `POST /api/v1/tenders/:tenderId/compliance/run`. Show a loading state with animated progress bar while running (this may take 10–30 seconds).

**Compliance table:**
Columns: Req ID | Requirement Text | Status | Confidence | Evidence | Source Doc
- Status column: pill badge — PASS (green), FAIL (red), PARTIAL (amber)
- Confidence: shown as a small bar (0–100%) + percentage number
- Evidence: truncated to 100 chars with "Show more" expand
- Filterable by status (PASS / FAIL / PARTIAL filter pills)
- Sortable by status and confidence

---

#### Tab: Win Score — `/tenders/[tenderId]/score`

Calls `GET /api/v1/tenders/:tenderId/score`

**GO/NO-GO Banner (full width, prominent):**
- GO: large green banner, checkmark icon, "Recommended: GO" in bold, overall score
- NO-GO: large red banner, X icon, "Recommended: NO-GO" in bold, overall score
- Banner has subtle radial glow matching the decision color

**Score Gauge:**
A large circular arc gauge (like a speedometer) showing the overall score 0–100. Fill color transitions: red (0–49) → amber (50–69) → green (70–100). Score number in center in `JetBrains Mono` font, large.

**Factor Score Cards — 5 cards in a row:**
- Mandatory Requirements Met
- Budget Alignment
- Domain Win Rate
- Deadline Feasibility
- Capability Coverage

Each card: label, horizontal bar fill showing score, percentage number. Bars colored by score level.

**Reasoning block:**
Card with "AI Reasoning" label, and the `reasoning` text from the API rendered in a styled blockquote-style container with a left blue border.

**"Score This Bid" button** if no score yet. Calls `POST /api/v1/tenders/:tenderId/score/run`. Show loading state.

---

#### Tab: Proposal — `/tenders/[tenderId]/proposal`

Calls `GET /api/v1/tenders/:tenderId/proposal`

**Top bar:**
- "Generate Proposal" button (if not yet generated) — calls `POST /api/v1/tenders/:tenderId/proposal/generate`, shows animated loading ("AI is drafting your proposal...") for potentially 30–60 seconds
- Export buttons row: "Export DOCX" and "Export PDF" (calls respective endpoints, downloads file)
- Section count badge: "12 sections"

**Proposal editor (main content):**
Left panel: Table of contents — a vertical list of all section IDs and truncated question text. Clicking a section scrolls to it / highlights it. Active section has accent highlight.

Right panel (scrollable): Each `ProposalSection` rendered as a card:
- Section ID badge + full question text
- AI-drafted response in a rich text editor (use a `<textarea>` that auto-expands, styled to look like a document editor with white/light bg and dark text)
- "Edited" badge (amber) shown if `is_edited: true`
- Last edited timestamp if edited
- "Evidence Used" collapsible section showing source documents
- Character count
- On blur/change: debounced auto-save calls `PATCH /api/v1/tenders/:tenderId/proposal/sections/:sectionId`
- Show "Saving..." / "Saved ✓" micro-indicator per section

---

### Screen 7: Settings (minimal)

Simple page with:
- User profile section (display name, email — read only from Firebase)
- "Sign out" button
- Environment info (API URL being used — from `NEXT_PUBLIC_API_URL`)

---

## Loading & Error States

Every data-fetching component must have three states:

1. **Loading:** Animated shimmer skeleton using shadcn/ui Skeleton component, matching the layout of the loaded content
2. **Error:** Error card with red border, error message, and "Retry" button
3. **Empty:** Friendly empty state with an SVG illustration, descriptive text, and a primary action CTA

---

## Firebase Setup

Create `lib/firebase.ts`:
```typescript
import { initializeApp, getApps } from 'firebase/app'
import { getAuth } from 'firebase/auth'

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
}

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig)
export const auth = getAuth(app)
```

Create `components/auth-provider.tsx` — a client component that wraps the app, listens to `onAuthStateChanged`, stores user in Zustand or React context, and redirects unauthenticated users away from dashboard routes to `/login`.

All `(dashboard)/` routes must check auth and redirect to `/login` if no user.

---

## Environment Variables

Create `.env.local.example`:
```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
```

---

## Specific Design Details to Nail

- Sidebar width: 240px, collapsible on mobile to icon-only (48px)
- All modals: centered overlay, `backdrop-blur-sm`, dark surface card, close on outside click
- File upload zones: dashed border becomes solid + accent color on dragover
- All destructive actions (Delete): require a confirmation dialog before proceeding
- Toast notifications (use shadcn/ui Toast): success (green), error (red), info (blue) — shown for all API actions
- All tables: sticky header, alternating row colors `bg-[#1A2744]` / `bg-[#1E2F52]`
- All buttons: consistent height (36px default, 40px for primary CTAs), no icon-only buttons without a tooltip
- Responsive: full layout works at 1280px minimum width; sidebar collapses at <768px

---

## What NOT to Do

- Do NOT put any raw data arrays or objects in page or component files — all data comes from `lib/mock-data.ts` or `lib/api.ts`
- Do NOT use `fetch()` directly in any component or page — always go through `lib/api.ts`
- Do NOT use `any` in TypeScript
- Do NOT create a separate layout per feature — use the single dashboard layout with sidebar
- Do NOT use light mode — the entire app is dark navy themed
- Do NOT skip loading and error states — every async data fetch needs all three states

---

## Deliverable Checklist

When complete, the following must all work from dummy data:

- [ ] Login and signup screens render correctly
- [ ] Sidebar navigation works between all pages
- [ ] Dashboard shows stats and recent tenders table
- [ ] Capability Library shows doc list and upload modal
- [ ] Tenders list shows cards, upload modal opens
- [ ] Tender workspace opens with all 5 tabs
- [ ] Extraction tab shows requirements table, eval criteria bars, Q&A accordion
- [ ] Compliance tab shows summary cards, table with PASS/FAIL/PARTIAL badges, filter pills
- [ ] Win Score tab shows GO/NO-GO banner, gauge, factor bars, reasoning
- [ ] Proposal tab shows section list, draft editor per section, export buttons
- [ ] All API function signatures in `lib/api.ts` match the endpoints listed above exactly
- [ ] `lib/mock-data.ts` is the single source of all dummy data
- [ ] `lib/types.ts` exports all interfaces
- [ ] No TypeScript errors
- [ ] Firebase auth wiring is in place (even if config keys are from `.env.local`)
