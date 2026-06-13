// lib/mock-data.ts
import type {
  CapabilityDoc,
  ComplianceReport,
  Proposal,
  Tender,
  TenderExtraction,
  WinScore,
} from './types'

export const MOCK_TENDERS: Tender[] = [
  {
    tender_id: 'tnd_001',
    filename: 'National-IT-Infrastructure-RFP-2025.pdf',
    uploaded_at: '2025-05-28T09:12:00Z',
    status: 'proposal_ready',
    title: 'National IT Infrastructure Modernization RFP 2025',
    issuing_org: 'Ministry of Information Technology',
    submission_deadline: '2025-07-15T17:00:00Z',
    domain: 'IT Infrastructure',
    win_score: 82,
  },
  {
    tender_id: 'tnd_002',
    filename: 'MoF-Core-Banking-Upgrade.pdf',
    uploaded_at: '2025-06-01T14:30:00Z',
    status: 'scored',
    title: 'Core Banking System Upgrade & Maintenance',
    issuing_org: 'Ministry of Finance',
    submission_deadline: '2025-07-30T17:00:00Z',
    domain: 'Financial Systems',
    win_score: 64,
  },
  {
    tender_id: 'tnd_003',
    filename: 'HealthDept-Telemedicine-Platform.pdf',
    uploaded_at: '2025-06-05T11:05:00Z',
    status: 'extracted',
    title: 'National Telemedicine Platform Development',
    issuing_org: 'Department of Health',
    submission_deadline: '2025-08-20T17:00:00Z',
    domain: 'Healthcare IT',
  },
  {
    tender_id: 'tnd_004',
    filename: 'Smart-City-Surveillance-Tender.pdf',
    uploaded_at: '2025-06-08T08:45:00Z',
    status: 'processing',
  },
  {
    tender_id: 'tnd_005',
    filename: 'Education-LMS-Procurement-2025.pdf',
    uploaded_at: '2025-06-09T16:20:00Z',
    status: 'scored',
    title: 'National Learning Management System Procurement',
    issuing_org: 'Higher Education Commission',
    submission_deadline: '2025-09-01T17:00:00Z',
    domain: 'EdTech',
    win_score: 48,
  },
]

const CAPABILITY_ROWS = [
  ['CAP-001', 'Cybersecurity', 'Project 1: Cybersecurity deployment for client', 'ISO 27001', 2023, 'PKR 15M', 34, 'International'],
  ['CAP-002', 'ERP Implementation', 'Project 2: ERP Implementation deployment for client', 'N/A', 2021, 'PKR 159M', 14, 'Federal Govt'],
  ['CAP-003', 'Road Construction', 'Project 3: Road Construction deployment for client', 'ISO 27001', 2020, 'PKR 177M', 32, 'Federal Govt'],
  ['CAP-004', 'Bridge Engineering', 'Project 4: Bridge Engineering deployment for client', 'N/A', 2025, 'PKR 73M', 24, 'Federal Govt'],
  ['CAP-005', 'Fleet Management', 'Project 5: Fleet Management deployment for client', 'PMP', 2022, 'PKR 137M', 26, 'International'],
  ['CAP-006', 'Hospital IT', 'Project 6: Hospital IT deployment for client', 'CMMI L3', 2020, 'PKR 154M', 19, 'International'],
  ['CAP-007', 'Medical Equipment', 'Project 7: Medical Equipment deployment for client', 'ISO 27001', 2022, 'PKR 94M', 19, 'Private Sector'],
  ['CAP-008', 'Solar Energy', 'Project 8: Solar Energy deployment for client', 'CMMI L3', 2024, 'PKR 31M', 33, 'Provincial Govt'],
  ['CAP-009', 'Network Design', 'Project 9: Network Design deployment for client', 'CMMI L3', 2022, 'PKR 182M', 21, 'Private Sector'],
  ['CAP-010', 'LMS Development', 'Project 10: LMS Development deployment for client', 'N/A', 2022, 'PKR 199M', 23, 'Federal Govt'],
  ['CAP-011', 'Mobile Banking', 'Project 11: Mobile Banking deployment for client', 'CE Mark', 2019, 'PKR 85M', 14, 'Private Sector'],
  ['CAP-012', 'Cloud Infrastructure', 'Project 12: Cloud Infrastructure deployment for client', 'ISO 27001', 2025, 'PKR 108M', 33, 'Federal Govt'],
  ['CAP-013', 'Cybersecurity', 'Project 13: Cybersecurity deployment for client', 'N/A', 2025, 'PKR 143M', 20, 'International'],
  ['CAP-014', 'ERP Implementation', 'Project 14: ERP Implementation deployment for client', 'ISO 27001', 2020, 'PKR 137M', 17, 'International'],
  ['CAP-015', 'Road Construction', 'Project 15: Road Construction deployment for client', 'N/A', 2022, 'PKR 199M', 7, 'Provincial Govt'],
  ['CAP-016', 'Bridge Engineering', 'Project 16: Bridge Engineering deployment for client', 'CMMI L3', 2023, 'PKR 38M', 35, 'Private Sector'],
  ['CAP-017', 'Fleet Management', 'Project 17: Fleet Management deployment for client', 'CE Mark', 2024, 'PKR 129M', 9, 'Federal Govt'],
  ['CAP-018', 'Hospital IT', 'Project 18: Hospital IT deployment for client', 'N/A', 2023, 'PKR 66M', 28, 'Provincial Govt'],
  ['CAP-019', 'Medical Equipment', 'Project 19: Medical Equipment deployment for client', 'CMMI L3', 2023, 'PKR 8M', 23, 'International'],
  ['CAP-020', 'Solar Energy', 'Project 20: Solar Energy deployment for client', 'ISO 27001', 2020, 'PKR 34M', 20, 'Federal Govt'],
  ['CAP-021', 'Network Design', 'Project 21: Network Design deployment for client', 'N/A', 2025, 'PKR 44M', 21, 'Private Sector'],
  ['CAP-022', 'LMS Development', 'Project 22: LMS Development deployment for client', 'ISO 9001', 2024, 'PKR 74M', 19, 'International'],
  ['CAP-023', 'Mobile Banking', 'Project 23: Mobile Banking deployment for client', 'CE Mark', 2020, 'PKR 121M', 23, 'Provincial Govt'],
  ['CAP-024', 'Cloud Infrastructure', 'Project 24: Cloud Infrastructure deployment for client', 'CE Mark', 2020, 'PKR 158M', 22, 'Provincial Govt'],
  ['CAP-025', 'Cybersecurity', 'Project 25: Cybersecurity deployment for client', 'ISO 27001', 2021, 'PKR 111M', 16, 'Private Sector'],
  ['CAP-026', 'ERP Implementation', 'Project 26: ERP Implementation deployment for client', 'ISO 27001', 2021, 'PKR 190M', 15, 'International'],
  ['CAP-027', 'Road Construction', 'Project 27: Road Construction deployment for client', 'PMP', 2022, 'PKR 142M', 21, 'Private Sector'],
  ['CAP-028', 'Bridge Engineering', 'Project 28: Bridge Engineering deployment for client', 'CMMI L3', 2023, 'PKR 200M', 23, 'International'],
  ['CAP-029', 'Fleet Management', 'Project 29: Fleet Management deployment for client', 'CE Mark', 2021, 'PKR 53M', 28, 'Provincial Govt'],
  ['CAP-030', 'Hospital IT', 'Project 30: Hospital IT deployment for client', 'ISO 9001', 2022, 'PKR 64M', 33, 'International'],
  ['CAP-031', 'Medical Equipment', 'Project 31: Medical Equipment deployment for client', 'ISO 27001', 2021, 'PKR 195M', 21, 'International'],
  ['CAP-032', 'Solar Energy', 'Project 32: Solar Energy deployment for client', 'CE Mark', 2024, 'PKR 171M', 10, 'International'],
  ['CAP-033', 'Network Design', 'Project 33: Network Design deployment for client', 'ISO 27001', 2020, 'PKR 133M', 36, 'Private Sector'],
  ['CAP-034', 'LMS Development', 'Project 34: LMS Development deployment for client', 'ISO 27001', 2025, 'PKR 117M', 9, 'International'],
  ['CAP-035', 'Mobile Banking', 'Project 35: Mobile Banking deployment for client', 'ISO 27001', 2024, 'PKR 41M', 19, 'Provincial Govt'],
  ['CAP-036', 'Cloud Infrastructure', 'Project 36: Cloud Infrastructure deployment for client', 'ISO 27001', 2022, 'PKR 72M', 16, 'International'],
  ['CAP-037', 'Cybersecurity', 'Project 37: Cybersecurity deployment for client', 'N/A', 2019, 'PKR 89M', 33, 'International'],
  ['CAP-038', 'ERP Implementation', 'Project 38: ERP Implementation deployment for client', 'CMMI L3', 2024, 'PKR 188M', 34, 'International'],
  ['CAP-039', 'Road Construction', 'Project 39: Road Construction deployment for client', 'ISO 9001', 2019, 'PKR 163M', 8, 'Provincial Govt'],
  ['CAP-040', 'Bridge Engineering', 'Project 40: Bridge Engineering deployment for client', 'N/A', 2024, 'PKR 78M', 13, 'Federal Govt'],
  ['CAP-041', 'Fleet Management', 'Project 41: Fleet Management deployment for client', 'CE Mark', 2019, 'PKR 199M', 26, 'Federal Govt'],
  ['CAP-042', 'Hospital IT', 'Project 42: Hospital IT deployment for client', 'CE Mark', 2020, 'PKR 182M', 15, 'Federal Govt'],
  ['CAP-043', 'Medical Equipment', 'Project 43: Medical Equipment deployment for client', 'ISO 27001', 2021, 'PKR 19M', 15, 'Private Sector'],
  ['CAP-044', 'Solar Energy', 'Project 44: Solar Energy deployment for client', 'CMMI L3', 2022, 'PKR 42M', 13, 'International'],
  ['CAP-045', 'Network Design', 'Project 45: Network Design deployment for client', 'ISO 9001', 2024, 'PKR 51M', 11, 'Provincial Govt'],
  ['CAP-046', 'LMS Development', 'Project 46: LMS Development deployment for client', 'ISO 27001', 2023, 'PKR 102M', 25, 'Provincial Govt'],
  ['CAP-047', 'Mobile Banking', 'Project 47: Mobile Banking deployment for client', 'CE Mark', 2023, 'PKR 41M', 13, 'International'],
  ['CAP-048', 'Cloud Infrastructure', 'Project 48: Cloud Infrastructure deployment for client', 'N/A', 2021, 'PKR 122M', 14, 'Federal Govt'],
  ['CAP-049', 'Cybersecurity', 'Project 49: Cybersecurity deployment for client', 'CE Mark', 2021, 'PKR 178M', 23, 'Provincial Govt'],
  ['CAP-050', 'ERP Implementation', 'Project 50: ERP Implementation deployment for client', 'ISO 27001', 2022, 'PKR 93M', 24, 'Private Sector'],
] as const

function capabilityFilename(id: string, domain: string) {
  return `${domain.toLowerCase().replaceAll(' ', '-')}-deployment-${id.toLowerCase()}.pdf`
}

export const MOCK_CAPABILITY_DOCS: CapabilityDoc[] = CAPABILITY_ROWS.map(
  ([
    id,
    domain,
    project_summary,
    certification,
    year_completed,
    contract_value,
    duration_months,
    client_type,
  ], index) => ({
    id,
    filename: capabilityFilename(id, domain),
    uploaded_at: new Date(Date.UTC(2024, 0, 3 + index * 5, 10, 30)).toISOString(),
    size_bytes: 220_000 + index * 18_437,
    status: 'ready',
    domain,
    certification,
    year_completed,
    contract_value,
    duration_months,
    client_type,
    project_summary,
  }),
)

export const MOCK_EXTRACTION: TenderExtraction = {
  tender_id: 'tnd_001',
  title: 'National IT Infrastructure Modernization RFP 2025',
  issuing_org: 'Ministry of Information Technology',
  submission_deadline: '2025-07-15T17:00:00Z',
  budget_min: 250_000_000,
  budget_max: 400_000_000,
  currency: 'PKR',
  domain: 'IT Infrastructure',
  mandatory_requirements: [
    {
      id: 'REQ-001',
      text: 'Vendor must hold a valid ISO 27001:2022 Information Security Management certification.',
      category: 'legal',
    },
    {
      id: 'REQ-002',
      text: 'Vendor must demonstrate at least 5 years of experience delivering enterprise-scale data center solutions.',
      category: 'experience',
    },
    {
      id: 'REQ-003',
      text: 'Proposed solution must support 99.99% uptime SLA with redundant failover architecture.',
      category: 'technical',
    },
    {
      id: 'REQ-004',
      text: 'Vendor must have a minimum annual turnover of PKR 500 million for the last 3 financial years.',
      category: 'financial',
    },
    {
      id: 'REQ-005',
      text: 'Solution must comply with national data residency laws; all data hosted within country borders.',
      category: 'legal',
    },
    {
      id: 'REQ-006',
      text: 'Vendor must provide at least 3 certified solution architects (CCIE / AWS Professional) on the team.',
      category: 'technical',
    },
    {
      id: 'REQ-007',
      text: 'Provide 24/7 on-site support with a guaranteed 2-hour critical incident response time.',
      category: 'technical',
    },
    {
      id: 'REQ-008',
      text: 'Submit audited financial statements for the last three fiscal years.',
      category: 'financial',
    },
  ],
  evaluation_criteria: [
    { criterion: 'Technical Solution & Architecture', weight: 35 },
    { criterion: 'Relevant Experience & Past Performance', weight: 25 },
    { criterion: 'Financial Proposal / Price', weight: 20 },
    { criterion: 'Team Composition & Qualifications', weight: 12 },
    { criterion: 'Support & SLA Commitments', weight: 8 },
  ],
  sla_requirements: [
    '99.99% platform availability measured monthly',
    '2-hour response time for critical (P1) incidents',
    '8-hour resolution target for high-priority (P2) incidents',
    'Quarterly disaster recovery drills with documented results',
  ],
  qa_sections: [
    {
      section_id: 'QA-01',
      question:
        'Describe your proposed data center architecture and how it achieves the required 99.99% uptime.',
    },
    {
      section_id: 'QA-02',
      question:
        'Detail your information security framework and how it aligns with ISO 27001 controls.',
    },
    {
      section_id: 'QA-03',
      question:
        'Provide three relevant case studies of comparable enterprise infrastructure deployments.',
    },
    {
      section_id: 'QA-04',
      question:
        'Describe your proposed support model, escalation matrix, and SLA management approach.',
    },
    {
      section_id: 'QA-05',
      question:
        'Explain your data residency and compliance approach for national data protection regulations.',
    },
  ],
  kpis: [
    'Mean time to recovery (MTTR) under 30 minutes',
    'Monthly availability ≥ 99.99%',
    'Customer satisfaction score ≥ 90%',
    'Zero critical security incidents per quarter',
  ],
}

export const MOCK_COMPLIANCE_REPORT: ComplianceReport = {
  tender_id: 'tnd_001',
  checked_at: '2025-06-09T18:00:00Z',
  pass_count: 5,
  partial_count: 2,
  fail_count: 1,
  items: [
    {
      requirement_id: 'REQ-001',
      requirement_text:
        'Vendor must hold a valid ISO 27001:2022 Information Security Management certification.',
      status: 'PASS',
      evidence:
        'ISO 27001:2022 certificate (cert no. ISMS-2024-8842) valid through Dec 2026 found in ISO-27001-Certification.pdf.',
      source_doc: 'ISO-27001-Certification.pdf',
      confidence: 0.98,
    },
    {
      requirement_id: 'REQ-002',
      requirement_text:
        'Vendor must demonstrate at least 5 years of experience delivering enterprise-scale data center solutions.',
      status: 'PASS',
      evidence:
        'Company profile lists 9 years of data center delivery with 12 enterprise references since 2016.',
      source_doc: 'Company-Profile-2025.pdf',
      confidence: 0.92,
    },
    {
      requirement_id: 'REQ-003',
      requirement_text:
        'Proposed solution must support 99.99% uptime SLA with redundant failover architecture.',
      status: 'PARTIAL',
      evidence:
        'Case studies show 99.95% achieved uptime; documented N+1 redundancy but no explicit 99.99% SLA commitment yet.',
      source_doc: 'Past-Project-Case-Studies.docx',
      confidence: 0.71,
    },
    {
      requirement_id: 'REQ-004',
      requirement_text:
        'Vendor must have a minimum annual turnover of PKR 500 million for the last 3 financial years.',
      status: 'PASS',
      evidence:
        'FY24 financial statement shows PKR 740M turnover; FY23 PKR 612M; FY22 PKR 534M — all above threshold.',
      source_doc: 'Financial-Statements-FY24.pdf',
      confidence: 0.95,
    },
    {
      requirement_id: 'REQ-005',
      requirement_text:
        'Solution must comply with national data residency laws; all data hosted within country borders.',
      status: 'PASS',
      evidence:
        'Company operates two Tier-III data centers domestically as documented in the company profile.',
      source_doc: 'Company-Profile-2025.pdf',
      confidence: 0.88,
    },
    {
      requirement_id: 'REQ-006',
      requirement_text:
        'Vendor must provide at least 3 certified solution architects (CCIE / AWS Professional) on the team.',
      status: 'PARTIAL',
      evidence:
        'Key personnel CVs identify 2 AWS Professional architects and 1 CCNP (not CCIE). One certification gap remains.',
      source_doc: 'Key-Personnel-CVs.pdf',
      confidence: 0.64,
    },
    {
      requirement_id: 'REQ-007',
      requirement_text:
        'Provide 24/7 on-site support with a guaranteed 2-hour critical incident response time.',
      status: 'PASS',
      evidence:
        'Past project case studies document a 24/7 NOC with a contractual 90-minute P1 response time.',
      source_doc: 'Past-Project-Case-Studies.docx',
      confidence: 0.9,
    },
    {
      requirement_id: 'REQ-008',
      requirement_text:
        'Submit audited financial statements for the last three fiscal years.',
      status: 'FAIL',
      evidence:
        'Only FY24 audited statement located in the capability library. FY23 and FY22 audited statements are missing.',
      source_doc: 'Financial-Statements-FY24.pdf',
      confidence: 0.85,
    },
  ],
}

export const MOCK_WIN_SCORE: WinScore = {
  tender_id: 'tnd_001',
  overall_score: 82,
  decision: 'GO',
  factors: {
    mandatory_requirements_met: 75,
    budget_alignment: 88,
    domain_win_rate: 79,
    deadline_feasibility: 91,
    capability_coverage: 84,
  },
  reasoning:
    'This is a strong opportunity that aligns well with our core data center and infrastructure capabilities. We satisfy the majority of mandatory requirements outright, with only two partial gaps (an explicit 99.99% SLA commitment and one additional CCIE-certified architect) that are readily closeable before submission. Our budget alignment is excellent and our domain win rate in IT infrastructure tenders is above 75%. The deadline is comfortably achievable given current team availability. Recommendation: GO, with priority actions to formalize the SLA commitment and onboard or certify one additional solution architect.',
  scored_at: '2025-06-09T19:30:00Z',
}

export const MOCK_PROPOSAL: Proposal = {
  tender_id: 'tnd_001',
  generated_at: '2025-06-09T19:30:00Z',
  total_sections: 5,
  edited_count: 1,
  sections: [
    {
      section_id: 'QA-01',
      question:
        'Describe your proposed data center architecture and how it achieves the required 99.99% uptime.',
      draft:
        'Our proposed architecture is built on a fully redundant, multi-zone Tier-III data center design engineered to exceed the required 99.99% availability target. Compute, storage, and networking layers each implement N+1 redundancy, with automated failover orchestrated across two geographically separated domestic facilities. Load is balanced through active-active clustering, and a hot standby site guarantees recovery point objectives (RPO) under 5 minutes and recovery time objectives (RTO) under 30 minutes. Continuous health monitoring and automated remediation reduce mean time to recovery, while quarterly disaster recovery drills validate the resilience of the design.',
      evidence_used: ['Company-Profile-2025.pdf', 'Past-Project-Case-Studies.docx'],
      is_edited: false,
      last_edited_at: null,
    },
    {
      section_id: 'QA-02',
      question:
        'Detail your information security framework and how it aligns with ISO 27001 controls.',
      draft:
        'Our information security framework is certified to ISO 27001:2022 (certificate ISMS-2024-8842) and governs the full lifecycle of data protection across the proposed solution. We implement the full Annex A control set, including access control, cryptography, operations security, and supplier relationships. All data is encrypted at rest (AES-256) and in transit (TLS 1.3). A dedicated security operations center provides continuous threat monitoring, and we conduct annual third-party penetration testing alongside internal quarterly audits.',
      evidence_used: ['ISO-27001-Certification.pdf'],
      is_edited: true,
      last_edited_at: '2025-06-09T20:10:00Z',
    },
    {
      section_id: 'QA-03',
      question:
        'Provide three relevant case studies of comparable enterprise infrastructure deployments.',
      draft:
        'Case Study 1 — National Revenue Authority: Delivered a dual-site data center consolidation supporting 4,000 concurrent users with 99.95% measured uptime over 24 months. Case Study 2 — Provincial Banking Consortium: Designed and operated a core banking infrastructure with a 90-minute P1 response SLA and zero critical incidents across the engagement. Case Study 3 — Telecom Operator Modernization: Migrated legacy workloads to a redundant private cloud, reducing operating costs by 28% while improving availability.',
      evidence_used: ['Past-Project-Case-Studies.docx'],
      is_edited: false,
      last_edited_at: null,
    },
    {
      section_id: 'QA-04',
      question:
        'Describe your proposed support model, escalation matrix, and SLA management approach.',
      draft:
        'We provide a 24/7 on-site and remote support model operated from our domestic Network Operations Center. Our escalation matrix defines four severity tiers with a contractual 2-hour response for P1 incidents (historically achieved in 90 minutes). A dedicated service delivery manager owns the SLA relationship, publishes monthly availability and performance reports, and chairs quarterly service reviews.',
      evidence_used: ['Past-Project-Case-Studies.docx', 'Company-Profile-2025.pdf'],
      is_edited: false,
      last_edited_at: null,
    },
    {
      section_id: 'QA-05',
      question:
        'Explain your data residency and compliance approach for national data protection regulations.',
      draft:
        'All customer data is hosted exclusively within national borders across our two domestic Tier-III data centers, fully satisfying data residency requirements. Our compliance program maps to national data protection regulations as well as ISO 27001 controls, with documented data processing records, breach notification procedures, and role-based access governance. We provide audit-ready evidence and support customer-led compliance inspections.',
      evidence_used: ['Company-Profile-2025.pdf', 'ISO-27001-Certification.pdf'],
      is_edited: false,
      last_edited_at: null,
    },
  ],
}
