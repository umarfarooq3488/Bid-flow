## Mobile App — Expo (React Native + NativeWind)

### Goal
Build the full BidFlow mobile client for iOS and Android using Expo managed
workflow. Feature parity with the web app (F1–F7). All API calls share the
same `lib/api.ts` contract and hit the same backend. The UI adapts to mobile
form factors using NativeWind and Expo-native components.

---

### Prompt

```
You are building the BidFlow Mobile App — a full Expo (React Native) client
with NativeWind, Firebase Auth, and feature parity with the web app (F1–F7).

## Context
Read 00_MASTER_CONTEXT.md in full before writing any code.
The backend is already complete (F0–F7). Do NOT modify any backend file.
The web app is complete (Next.js). Do NOT copy web JSX into mobile — React
Native uses different primitives (View, Text, TouchableOpacity, FlatList, etc.).

## Project structure to create

```
mobile/
├── app/                         # Expo Router file-based navigation
│   ├── _layout.tsx              # Root layout — auth guard + tab navigator
│   ├── (auth)/
│   │   ├── login.tsx
│   │   └── signup.tsx
│   ├── (tabs)/
│   │   ├── _layout.tsx          # Bottom tab bar
│   │   ├── index.tsx            # Dashboard / Home
│   │   ├── tenders.tsx          # Tender list
│   │   └── library.tsx          # Capability library
│   └── tender/
│       ├── [id].tsx             # Tender detail (overview)
│       ├── [id]/compliance.tsx  # Compliance checklist
│       ├── [id]/score.tsx       # Win score dashboard
│       ├── [id]/proposal.tsx    # Proposal editor
│       └── [id]/workspace.tsx   # Workspace hub
├── lib/
│   └── api.ts                   # SHARED — same interface as web, adapted for RN
├── components/
│   ├── ui/                      # Reusable primitives
│   │   ├── Button.tsx
│   │   ├── Card.tsx
│   │   ├── Badge.tsx
│   │   ├── Spinner.tsx
│   │   ├── Toast.tsx
│   │   └── ScoreGauge.tsx       # SVG circular gauge (react-native-svg)
│   ├── tender/
│   │   ├── TenderCard.tsx
│   │   ├── RequirementRow.tsx
│   │   ├── ComplianceRow.tsx
│   │   ├── ScoreFactorBar.tsx
│   │   └── ProposalCard.tsx
│   └── layout/
│       ├── ScreenHeader.tsx
│       └── EmptyState.tsx
├── hooks/
│   ├── useAuth.ts
│   └── useTender.ts
├── store/
│   └── auth-store.ts            # Zustand — Firebase user token
├── constants/
│   └── colors.ts                # Design tokens
├── app.json
└── package.json
```

## lib/api.ts — mobile adaptation

The mobile `lib/api.ts` has the SAME function signatures as the web version
(same function names, same TypeScript interfaces) but differs in two ways:

1. Base URL: reads from `process.env.EXPO_PUBLIC_API_URL` instead of
   `NEXT_PUBLIC_API_URL`.
2. Auth token: retrieved via `auth.currentUser?.getIdToken()` from the
   Expo Firebase SDK instead of Next.js Firebase.

File upload (for tender and capability library) uses `FormData` with
`fetch` directly (no `apiFetch` wrapper for multipart) — this is the
only exception to the "all calls through api.ts" rule, and it must be
documented with a comment.

Export downloads (DOCX/PDF) use `expo-file-system` + `expo-sharing`
instead of `URL.createObjectURL`.

## Authentication (F1 equivalent)

### `app/(auth)/login.tsx`
- Logo centred at top (use the text "BidFlow" styled as a wordmark if no
  asset is available)
- Email + Password inputs (NativeWind styled TextInput)
- "Sign In" primary button
- "Continue with Google" button using `expo-auth-session` + Firebase
  Google provider
- "Don't have an account? Sign Up" link
- Error messages shown as inline red text below the relevant input

### `app/(auth)/signup.tsx`
- Full name, email, password, confirm password
- "Create Account" primary button
- "Already have an account? Sign In" link

### Auth guard in `app/_layout.tsx`
- If `auth.currentUser` is null, redirect to `/(auth)/login`
- Persist session using Firebase's built-in token persistence (Expo AsyncStorage)
- Wrap the whole app in a Zustand `auth-store` that holds the Firebase
  user and token

## Dashboard / Home tab (`app/(tabs)/index.tsx`)

Layout (ScrollView):
- Greeting header: "Good morning, {user.displayName}" (adjust by time of day)
- Stats row — three compact stat cards:
    Active Tenders | Proposals Ready | Avg Win Score
  (fetched from `GET /api/v1/tenders` and derived client-side)
- "Recent Tenders" section — last 3 tenders as `TenderCard` components
- "Quick Actions" section — two large touchable cards:
    [Upload New Tender 📄]    [Manage Capability Library 📚]

## Tender List tab (`app/(tabs)/tenders.tsx`)

- SearchBar at top (filters list client-side by title/domain)
- FlatList of `TenderCard` components
  Each card shows: title, issuing_org, domain, deadline, status indicator
- FAB (Floating Action Button) bottom-right: opens upload sheet
- Pull-to-refresh triggers re-fetch from API

### Upload sheet (bottom sheet modal using `@gorhom/bottom-sheet`)
- File picker button using `expo-document-picker` (PDF/DOCX only)
- Selected file name shown in a preview chip
- "Upload & Extract" primary button
- Animated progress bar + "Extracting requirements…" text while waiting
- On success: navigate to `tender/[id]` (the new tender's detail page)

## Capability Library tab (`app/(tabs)/library.tsx`)

- List of uploaded capability documents (from `GET /api/v1/rag/knowledge-base`)
  Each row: filename + upload date + domain tag + delete icon
- "Add Document" button at top-right opens the document picker
- Delete triggers confirmation bottom sheet before calling DELETE endpoint
- Empty state: "No documents yet. Add your first capability document."

## Tender Detail — Overview (`app/tender/[id].tsx`)

Rendered as a scrollable screen with a sticky header showing the tender title
and a horizontal scrollable pill tab bar:
  Overview · Compliance · Score · Proposal · Workspace

Content for Overview tab:
- Info section: title, issuing_org, domain, deadline (formatted as "DD MMM YYYY"),
  budget range
- "Mandatory Requirements ({count})" expandable section — FlatList of
  `RequirementRow` components
- "Evaluation Criteria" expandable section — rows with criterion + weight bar
- "SLA Requirements" and "KPIs" as chips
- Action buttons at bottom (stacked, full-width):
    "Run Compliance Check" (primary)
    "Calculate Win Score" (secondary)
    "Generate Proposal" (secondary)

## Compliance screen (`app/tender/[id]/compliance.tsx`)

- Status summary row: three stat chips (PASS / PARTIAL / FAIL counts) +
  overall compliance % badge
- Horizontal filter pill tabs: All | PASS | PARTIAL | FAIL
- FlatList of `ComplianceRow` components:
  Each row: status icon | req-id badge | requirement text (2-line truncated,
  tap to expand) | confidence pill
- If not run: EmptyState with "Run Compliance Check" button
- Loading skeleton (3 placeholder rows) while POST is in-flight
- "Export CSV" button in header — uses `expo-sharing` to share the CSV file

## Win Score screen (`app/tender/[id]/score.tsx`)

- Centred `ScoreGauge` (SVG, 180px, built with `react-native-svg`)
  — animated arc fill on mount (Animated API or Reanimated)
  — GO/NO-GO badge centred below the gauge
- Factor breakdown: FlatList of `ScoreFactorBar` rows
  — animated width on mount
  — colour coded: ≥70 green, 40–69 amber, <40 red
- Reasoning card: Card component with "Strategic Assessment" heading + body text
- "Generate Proposal" primary button at bottom
- "Re-score" text link below the button
- If not run: EmptyState with "Calculate Win Score" button

## Proposal screen (`app/tender/[id]/proposal.tsx`)

- FlatList of `ProposalCard` components (one per qa_section)
  Each card:
  - Section ID badge + question text (2-line truncated, tap header to expand)
  - Draft text in a scrollable TextInput (multiline, editable)
  - Word count footer
  - Evidence chips (horizontal ScrollView of grey pill badges)
  - Footer actions: "Regenerate ↺" icon button | "Reviewed ✓" toggle |
    amber "Edited" badge when is_edited
  - Auto-save: debounce 1 500 ms → PATCH endpoint
    "Saving…" / "Saved ✓" micro-text in footer
- "Generate All" button in header (calls POST /generate, shows progress toast)
- "Export DOCX" button in header — uses `expo-file-system` + `expo-sharing`

## Workspace screen (`app/tender/[id]/workspace.tsx`)

- Calls `GET /workspace` on mount to load all data in one request
- Renders the same four tabs as the Overview screen but with embedded content:
  - Overview: same as tender detail overview but read-only
  - Compliance: summary stats + compact list (non-editable)
  - Score: gauge + factors + reasoning (same as score screen)
  - Proposal: same editable cards as proposal screen
- Top action bar (horizontal scroll if needed):
    [Export DOCX 📄] [Export PDF 📊] [Re-score ↻] [Regenerate Proposal ↺]

## Design system (`constants/colors.ts`)

Use this exact token set:

```typescript
export const Colors = {
  primary: '#1E3A5F',       // deep navy — primary actions, active states
  primaryLight: '#2E5F9E',  // lighter navy — secondary buttons
  accent: '#F59E0B',        // amber — PARTIAL status, edited badge
  success: '#10B981',       // emerald — PASS status, GO decision, saved indicator
  danger: '#EF4444',        // red — FAIL status, NO-GO decision, errors
  surface: '#F8FAFC',       // near-white — screen background
  card: '#FFFFFF',          // card backgrounds
  border: '#E2E8F0',        // card borders, dividers
  textPrimary: '#1E293B',   // headings, primary text
  textSecondary: '#64748B', // subheadings, labels
  textMuted: '#94A3B8',     // placeholders, timestamps
}
```

Apply via NativeWind utility classes wherever possible. Use inline style
objects only when NativeWind cannot express the value (e.g. the SVG gauge).

## Component specifications

### `ScoreGauge.tsx`
- Props: `score: number` (0–100), `size?: number` (default 180), `decision: "GO" | "NO-GO"`
- Built with `react-native-svg` (`Svg`, `Circle`)
- Two circles: background track (grey, strokeWidth 12) + foreground arc
  (green if GO, red if NO-GO, strokeWidth 12)
- Arc fill animated on mount using React Native's `Animated.Value` + `interpolate`
- Score number centred in large bold text, decision label below it in smaller text

### `ScoreFactorBar.tsx`
- Props: `label: string`, `score: number`, `weight: number`
- Row: label text (flex 1) | animated bar (flex 2) | score text + weight badge
- Bar background: border rounded; fill colour based on score threshold

### `ProposalCard.tsx`
- Props: `section: ProposalSection`, `onRegenerate`, `onSave`, `onMarkReviewed`
- Manages its own `isReviewed` local state (green left border when true)
- Debounce logic lives inside this component using `useRef` + `setTimeout`

### `ComplianceRow.tsx`
- Props: `item: ComplianceItem`
- Expandable: tap anywhere on the row to show full evidence text
- Status icon: ✅ PASS | ⚠️ PARTIAL | ❌ FAIL

## Dependencies to add to `mobile/package.json`

```json
"dependencies": {
  "expo": "~51.0.0",
  "expo-router": "~3.5.0",
  "expo-document-picker": "~12.0.0",
  "expo-file-system": "~17.0.0",
  "expo-sharing": "~12.0.0",
  "expo-auth-session": "~5.5.0",
  "expo-web-browser": "~13.0.0",
  "@gorhom/bottom-sheet": "^4.6.0",
  "react-native-svg": "^15.0.0",
  "nativewind": "^4.0.0",
  "zustand": "^4.5.0",
  "firebase": "^10.0.0",
  "@react-native-async-storage/async-storage": "^1.23.0",
  "react-native-reanimated": "^3.10.0"
}
```

## Constraints
- Expo managed workflow only — no bare workflow, no native modules beyond
  those listed in the dependencies above.
- All API calls go through `mobile/lib/api.ts` — the only exceptions are the
  two multipart file-upload calls (documented with a comment).
- Every screen that requires auth must redirect to `/(auth)/login` if the
  user is not signed in — use the root `_layout.tsx` guard.
- NativeWind for all styling; inline styles only for SVG and animated values.
- No class components; functional components with hooks only.
- TypeScript strict mode, no `any`.
- The `Colors` token set above must be the only source of colour values —
  no hardcoded hex strings anywhere else.
- `react-native-svg` and `Reanimated` require `babel.config.js` plugins —
  include the correct config in the scaffold.
- Test that file upload works on both iOS simulator and Android emulator
  before marking the feature done.
```

---

### Acceptance Criteria — Mobile App

#### Authentication

| # | Criterion |
|---|-----------|
| AC-MOB-01 | Login with email/password succeeds and navigates to the home tab |
| AC-MOB-02 | Google Sign-In flow completes without error on both iOS and Android |
| AC-MOB-03 | Session persists after app restart (AsyncStorage token) |
| AC-MOB-04 | Unauthenticated deep-link to any tender screen redirects to login |

#### Tender Management

| # | Criterion |
|---|-----------|
| AC-MOB-05 | Document picker opens and filters to PDF/DOCX only |
| AC-MOB-06 | Upload progress bar is visible during the extraction wait |
| AC-MOB-07 | After upload, app navigates to the new tender's detail screen |
| AC-MOB-08 | Tender list refreshes on pull-to-refresh |
| AC-MOB-09 | Search filters the tender list client-side without an API call |

#### Compliance

| # | Criterion |
|---|-----------|
| AC-MOB-10 | "Run Compliance Check" button shows a loading skeleton while POST is in-flight |
| AC-MOB-11 | Filter tabs (All / PASS / PARTIAL / FAIL) filter the FlatList correctly |
| AC-MOB-12 | Tapping a compliance row expands the full evidence text |
| AC-MOB-13 | "Export CSV" shares a valid CSV file via the native share sheet |

#### Win Score

| # | Criterion |
|---|-----------|
| AC-MOB-14 | `ScoreGauge` arc animates from 0 to `overall_score` on mount |
| AC-MOB-15 | GO badge is green, NO-GO badge is red |
| AC-MOB-16 | Factor bars animate width on mount |
| AC-MOB-17 | Reasoning text is fully readable without horizontal scroll |

#### Proposal

| # | Criterion |
|---|-----------|
| AC-MOB-18 | Each `ProposalCard` TextInput is editable and auto-saves after 1 500 ms |
| AC-MOB-19 | "Saving…" / "Saved ✓" indicator appears in the card footer |
| AC-MOB-20 | "Regenerate ↺" shows a spinner on that card only |
| AC-MOB-21 | "is_edited" amber badge appears after manual edit |
| AC-MOB-22 | "Export DOCX" shares the downloaded DOCX via the native share sheet |

#### Workspace & Design

| # | Criterion |
|---|-----------|
| AC-MOB-23 | Workspace screen loads with one API call (`GET /workspace`) |
| AC-MOB-24 | Tab switching in workspace is instant (no loading between tabs) |
| AC-MOB-25 | All colours in the app derive from `constants/colors.ts` — no hardcoded hex |
| AC-MOB-26 | App renders correctly on iPhone 14 screen size (390×844) and Pixel 7 (412×915) |
| AC-MOB-27 | No TypeScript errors (`npx tsc --noEmit` passes clean) |
| AC-MOB-28 | All protected screens redirect to login when signed out |

---

## Session startup checklist (for every agent session)

1. Paste `00_MASTER_CONTEXT.md` first.
2. Paste the relevant feature prompt above.
3. Confirm the agent acknowledges: files to KEEP, files to CREATE, and the
   singleton pattern to follow (backend) or the `Colors` token system (mobile).
4. After each file is written, run the relevant check:
   - Backend: `python -c "from chatbot.api.tender import router"` — no import errors
   - Web: `npx tsc --noEmit` — no TypeScript errors
   - Mobile: `npx tsc --noEmit` — no TypeScript errors
5. Verify auth middleware is applied on every new endpoint before marking done.
