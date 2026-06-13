// lib/types.ts

export interface CapabilityDoc {
  id: string
  filename: string
  uploaded_at: string
  size_bytes: number
  status: 'processing' | 'ready' | 'error'
  domain?: string
  certification?: string
  year_completed?: number
  contract_value?: string
  duration_months?: number
  client_type?: 'Federal Govt' | 'Provincial Govt' | 'Private Sector' | 'International'
  project_summary?: string
}

export interface CapabilityLibraryStats {
  total_docs: number
  domains_covered: string[]
  certifications: string[]
  last_updated: string
}

export interface ApiResponse<T> {
  success: boolean
  data: T
  error?: string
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
  win_score?: number
}

export interface TenderSummary {
  tender_id: string
  title: string
  issuing_org: string
  submission_deadline: string | null
  domain: string
  uploaded_at: string | null
  win_score?: number | null
  has_proposal?: boolean
}

export interface Requirement {
  id: string
  text: string
  category: 'technical' | 'financial' | 'legal' | 'experience' | 'other'
}

export interface EvaluationCriterion {
  criterion: string
  weight: number | null
}

export interface QASection {
  section_id: string
  question: string
}

export interface TenderExtraction {
  tender_id: string
  title: string
  issuing_org: string
  submission_deadline: string | null
  budget_min: number | null
  budget_max: number | null
  currency: string | null
  domain: string
  mandatory_requirements: Requirement[]
  evaluation_criteria: EvaluationCriterion[]
  sla_requirements: string[]
  qa_sections: QASection[]
  kpis: string[]
  uploaded_at?: string | null
  user_id?: string | null
  rfp_reference_number?: string | null
  proposal_validity_days?: number | null
}

export interface ExtractionResult extends TenderExtraction { }

export interface ComplianceItem {
  requirement_id: string
  requirement_text: string
  status: 'PASS' | 'FAIL' | 'PARTIAL'
  evidence: string
  source_doc: string | null
  confidence: number
}

export interface ComplianceResult {
  tender_id: string
  items: ComplianceItem[]
  checked_at: string
  pass_count: number
  partial_count: number
  fail_count: number
}

export interface ComplianceReport extends ComplianceResult { }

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
  scored_at: string
}

export interface ProposalSection {
  section_id: string
  question: string
  draft: string
  evidence_used: string[]
  is_edited: boolean
  last_edited_at: string | null
  word_count?: number | null
}

export interface ProposalResult {
  tender_id: string
  generated_at: string
  sections: ProposalSection[]
  total_sections: number
  edited_count: number
}

export interface Proposal extends ProposalResult { }

export interface TenderWorkspaceData {
  tender: ExtractionResult
  compliance: ComplianceReport | null
  score: WinScore | null
  proposal: ProposalResult | null
}
