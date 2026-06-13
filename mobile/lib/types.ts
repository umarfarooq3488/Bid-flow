/**
 * BidFlow — Shared TypeScript interfaces for all API data models.
 *
 * These interfaces mirror the backend Pydantic models and are used
 * across the entire mobile app for type safety.
 */

// ─── Tender ──────────────────────────────────────────────────────────
export interface MandatoryRequirement {
  id: string;
  text: string;
  category: 'technical' | 'legal' | 'financial' | 'administrative' | 'other';
}

export interface EvaluationCriterion {
  criterion: string;
  weight: number;
}

export interface QASection {
  section_id: string;
  question: string;
}

export interface Tender {
  tender_id: string;
  title: string;
  issuing_org: string;
  submission_deadline: string;
  budget_min: number;
  budget_max: number;
  currency: string;
  domain: string;
  mandatory_requirements: MandatoryRequirement[];
  evaluation_criteria: EvaluationCriterion[];
  sla_requirements: string[];
  qa_sections: QASection[];
  kpis: string[];
  status?: 'draft' | 'active' | 'submitted' | 'won' | 'lost';
  created_at?: string;
}

// ─── Compliance ──────────────────────────────────────────────────────
export type ComplianceStatus = 'PASS' | 'FAIL' | 'PARTIAL';

export interface ComplianceItem {
  requirement_id: string;
  requirement_text: string;
  status: ComplianceStatus;
  evidence: string;
  source_doc: string;
  confidence: number;
}

export interface ComplianceResult {
  tender_id: string;
  items: ComplianceItem[];
  summary: {
    total: number;
    pass: number;
    partial: number;
    fail: number;
    overall_percentage: number;
  };
}

// ─── Win Score ────────────────────────────────────────────────────────
export type WinDecision = 'GO' | 'NO-GO';

export interface WinScoreFactors {
  mandatory_requirements_met: number;
  budget_alignment: number;
  domain_win_rate: number;
  deadline_feasibility: number;
  capability_coverage: number;
}

export interface WinScore {
  tender_id: string;
  overall_score: number;
  decision: WinDecision;
  factors: WinScoreFactors;
  reasoning: string;
}

// ─── Proposal ────────────────────────────────────────────────────────
export interface ProposalSection {
  section_id: string;
  question: string;
  draft: string;
  evidence_used: string[];
  is_edited: boolean;
  last_edited_at: string | null;
}

export interface ProposalResult {
  tender_id: string;
  sections: ProposalSection[];
}

// ─── Capability Library ──────────────────────────────────────────────
export interface CapabilityDocument {
  id: string;
  filename: string;
  upload_date: string;
  domain?: string;
  chunk_count?: number;
}

// ─── Workspace ───────────────────────────────────────────────────────
export interface WorkspaceData {
  tender: Tender;
  compliance: ComplianceResult | null;
  score: WinScore | null;
  proposal: ProposalResult | null;
}

// ─── API Response Envelope ───────────────────────────────────────────
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
}

// ─── Auth ────────────────────────────────────────────────────────────
export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}
