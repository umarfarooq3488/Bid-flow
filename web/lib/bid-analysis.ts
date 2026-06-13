import type {
  CapabilityDoc,
  ComplianceItem,
  ComplianceReport,
  ExtractionResult,
  Requirement,
  WinScore,
} from './types'

const STOP_WORDS = new Set([
  'a',
  'all',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'have',
  'in',
  'is',
  'it',
  'last',
  'must',
  'of',
  'on',
  'or',
  'our',
  'provide',
  'required',
  'shall',
  'should',
  'submit',
  'support',
  'the',
  'to',
  'vendor',
  'with',
])

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value))
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9.+/%]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokens(value: string): string[] {
  return normalizeText(value)
    .split(' ')
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token))
}

function capabilityText(doc: CapabilityDoc): string {
  return [
    doc.filename,
    doc.domain,
    doc.certification,
    doc.project_summary,
    doc.client_type,
    doc.contract_value,
    doc.year_completed?.toString(),
  ]
    .filter(Boolean)
    .join(' ')
}

function capabilityName(doc: CapabilityDoc): string {
  return doc.domain || doc.project_summary || doc.filename
}

function scoreRequirementAgainstDoc(requirement: Requirement, doc: CapabilityDoc) {
  const requirementTokens = tokens(requirement.text)
  const docText = normalizeText(capabilityText(doc))
  const docTokens = new Set(tokens(capabilityText(doc)))
  const matchingTokens = requirementTokens.filter(
    (token) => docTokens.has(token) || docText.includes(token),
  )
  const uniqueMatches = Array.from(new Set(matchingTokens))

  if (uniqueMatches.length === 0) {
    return { score: 0, matches: uniqueMatches }
  }

  const coverage = uniqueMatches.length / Math.max(requirementTokens.length, 1)
  const nameTokens = tokens(capabilityName(doc))
  const capabilityNameHit = uniqueMatches.some((token) => nameTokens.includes(token))
  const certificationHit =
    Boolean(doc.certification) &&
    tokens(doc.certification ?? '').some((token) => requirementTokens.includes(token))

  const score =
    uniqueMatches.length * 18 +
    coverage * 35 +
    (capabilityNameHit ? 25 : 0) +
    (certificationHit ? 20 : 0)

  return { score, matches: uniqueMatches }
}

function bestCapabilityMatch(requirement: Requirement, docs: CapabilityDoc[]) {
  return docs
    .filter((doc) => doc.status === 'ready')
    .map((doc) => ({
      doc,
      ...scoreRequirementAgainstDoc(requirement, doc),
    }))
    .sort((a, b) => b.score - a.score)[0]
}

function complianceItem(requirement: Requirement, docs: CapabilityDoc[]): ComplianceItem {
  const match = bestCapabilityMatch(requirement, docs)

  if (!match || match.matches.length === 0) {
    return {
      requirement_id: requirement.id,
      requirement_text: requirement.text,
      status: 'FAIL',
      evidence:
        'No matching capability keyword was found in the capability library for this requirement.',
      source_doc: null,
      confidence: 0.35,
    }
  }

  const status: ComplianceItem['status'] = match.score >= 42 ? 'PASS' : 'PARTIAL'
  const confidence = status === 'PASS' ? clamp(0.72 + match.score / 220, 0.72, 0.96) : 0.58
  const matchedWords = match.matches.slice(0, 5).join(', ')
  const capability = capabilityName(match.doc)

  return {
    requirement_id: requirement.id,
    requirement_text: requirement.text,
    status,
    evidence:
      status === 'PASS'
        ? `Passed because requirement keyword(s) "${matchedWords}" match the capability "${capability}".`
        : `Partially matched keyword(s) "${matchedWords}" in "${capability}", but coverage is limited and should be reviewed.`,
    source_doc: match.doc.filename,
    confidence,
  }
}

export function buildComplianceReport(
  tender: ExtractionResult,
  docs: CapabilityDoc[],
): ComplianceReport {
  const items = tender.mandatory_requirements.map((requirement) =>
    complianceItem(requirement, docs),
  )

  return {
    tender_id: tender.tender_id,
    items,
    checked_at: new Date().toISOString(),
    pass_count: items.filter((item) => item.status === 'PASS').length,
    partial_count: items.filter((item) => item.status === 'PARTIAL').length,
    fail_count: items.filter((item) => item.status === 'FAIL').length,
  }
}

function deadlineFeasibility(deadline: string | null): number {
  if (!deadline) return 55
  const days = Math.ceil(
    (new Date(deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
  )
  if (days >= 30) return 95
  if (days >= 14) return 82
  if (days >= 7) return 65
  if (days >= 3) return 42
  return 20
}

function domainWinRate(tender: ExtractionResult, docs: CapabilityDoc[]): number {
  const domain = normalizeText(tender.domain)
  if (!domain) return 55

  const readyDocs = docs.filter((doc) => doc.status === 'ready')
  if (readyDocs.length === 0) return 35

  const matchingDocs = readyDocs.filter((doc) =>
    normalizeText(capabilityText(doc)).includes(domain),
  )

  return clamp(45 + (matchingDocs.length / readyDocs.length) * 100)
}

function budgetAlignment(tender: ExtractionResult): number {
  if (!tender.budget_min && !tender.budget_max) return 68
  const maxBudget = tender.budget_max ?? tender.budget_min ?? 0
  if (maxBudget <= 0) return 68
  return maxBudget >= 50_000_000 ? 82 : 62
}

export function buildWinScore(
  tender: ExtractionResult,
  compliance: ComplianceReport,
  docs: CapabilityDoc[],
): WinScore {
  const total = Math.max(compliance.items.length, 1)
  const mandatory = Math.round(
    ((compliance.pass_count + compliance.partial_count * 0.5) / total) * 100,
  )
  const capabilityCoverage = Math.round(
    (compliance.items.reduce((sum, item) => {
      if (item.status === 'PASS') return sum + 100
      if (item.status === 'PARTIAL') return sum + 55
      return sum + 15
    }, 0) /
      total),
  )
  const factors: WinScore['factors'] = {
    mandatory_requirements_met: mandatory,
    budget_alignment: budgetAlignment(tender),
    domain_win_rate: domainWinRate(tender, docs),
    deadline_feasibility: deadlineFeasibility(tender.submission_deadline),
    capability_coverage: capabilityCoverage,
  }
  const overall = Math.round(
    factors.mandatory_requirements_met * 0.35 +
      factors.capability_coverage * 0.25 +
      factors.budget_alignment * 0.15 +
      factors.domain_win_rate * 0.15 +
      factors.deadline_feasibility * 0.1,
  )
  const decision: WinScore['decision'] = overall >= 65 && mandatory >= 60 ? 'GO' : 'NO-GO'

  return {
    tender_id: tender.tender_id,
    overall_score: clamp(overall),
    decision,
    factors,
    reasoning: `${decision}: ${compliance.pass_count} of ${total} mandatory requirements passed and ${compliance.partial_count} partially matched. The score combines requirement compliance, capability coverage, budget fit, domain evidence, and deadline feasibility. Review failed or partial items before submission.`,
    scored_at: new Date().toISOString(),
  }
}
