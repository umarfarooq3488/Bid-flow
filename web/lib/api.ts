// lib/api.ts
import type {
  ApiResponse,
  CapabilityDoc,
  CapabilityLibraryStats,
  ComplianceResult,
  ComplianceReport,
  ExtractionResult,
  Proposal,
  ProposalResult,
  ProposalSection,
  TenderWorkspaceData,
  TenderSummary,
  WinScore,
} from './types'
import { buildComplianceReport, buildWinScore } from './bid-analysis'
import {
  MOCK_CAPABILITY_DOCS,
  MOCK_COMPLIANCE_REPORT,
  MOCK_WIN_SCORE,
} from './mock-data'

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'

const storageKey = {
  tender: (tenderId: string) => `bidflow:tender:${tenderId}`,
  compliance: (tenderId: string) => `bidflow:compliance:${tenderId}`,
  score: (tenderId: string) => `bidflow:score:${tenderId}`,
  proposal: (tenderId: string) => `bidflow:proposal:${tenderId}`,
  tenderList: () => 'bidflow:tenders:list',
}

// TTL in ms: tender details 10 min, compliance/score 30 min, list 2 min
const CACHE_TTL = {
  tender: 10 * 60 * 1000,
  compliance: 30 * 60 * 1000,
  score: 30 * 60 * 1000,
  list: 2 * 60 * 1000,
}

const pendingGetRequests = new Map<string, Promise<unknown>>()

function readCache<T>(key: string, ttl?: number): T | null {
  if (typeof window === 'undefined') return null
  const raw = window.localStorage.getItem(key)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { data: T; ts: number } | T
    // Support both legacy (plain value) and TTL-wrapped format
    if (parsed && typeof parsed === 'object' && 'ts' in (parsed as object)) {
      const wrapped = parsed as { data: T; ts: number }
      if (ttl && Date.now() - wrapped.ts > ttl) {
        window.localStorage.removeItem(key)
        return null
      }
      return wrapped.data
    }
    return parsed as T
  } catch {
    window.localStorage.removeItem(key)
    return null
  }
}

function writeCache<T>(key: string, value: T) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(key, JSON.stringify({ data: value, ts: Date.now() }))
}

function removeCache(key: string) {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(key)
}

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const method = options?.method?.toUpperCase() ?? 'GET'
  const pendingKey = method === 'GET' ? path : null
  if (pendingKey) {
    const pending = pendingGetRequests.get(pendingKey)
    if (pending) return pending as Promise<T>
  }

  const { getAuth } = await import('firebase/auth')
  const auth = getAuth()
  const user = auth.currentUser
  const token = user ? await user.getIdToken() : ''

  const request = fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options?.headers,
    },
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res
        .json()
        .catch(() => ({ error: 'Request failed' }))
      throw new Error(err.error || err.detail || 'Request failed')
    }

    return res.json() as Promise<T>
  })

  if (pendingKey) {
    pendingGetRequests.set(pendingKey, request)
    request.then(
      () => pendingGetRequests.delete(pendingKey),
      () => pendingGetRequests.delete(pendingKey),
    )
  }

  return request
}

async function apiUpload<T>(path: string, file: File): Promise<T> {
  const { getAuth } = await import('firebase/auth')
  const auth = getAuth()
  const user = auth.currentUser
  const token = user ? await user.getIdToken() : ''

  const formData = new FormData()
  formData.append('file', file)

  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  })

  if (!res.ok) {
    const err = await res
      .json()
      .catch(() => ({ error: 'Upload failed' }))
    throw new Error(err.error || err.detail || 'Upload failed')
  }

  return res.json() as Promise<T>
}

async function apiFetchFormData<T>(
  path: string,
  formData: FormData,
): Promise<T> {
  const { getAuth } = await import('firebase/auth')
  const auth = getAuth()
  const user = auth.currentUser
  const token = user ? await user.getIdToken() : ''

  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  })

  if (!res.ok) {
    const err = (await res
      .json()
      .catch(() => ({ error: 'Upload failed' }))) as {
        error?: string
        detail?: string
      }
    throw new Error(err.error || err.detail || 'Upload failed')
  }

  return res.json() as Promise<T>
}

async function apiBlob(path: string): Promise<Blob> {
  const { getAuth } = await import('firebase/auth')
  const auth = getAuth()
  const user = auth.currentUser
  const token = user ? await user.getIdToken() : ''

  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })

  if (!res.ok) throw new Error('Export failed')
  return res.blob()
}

// F2 — Capability Library
export function uploadCapabilityDoc(
  file: File,
): Promise<ApiResponse<CapabilityDoc>> {
  const formData = new FormData()
  formData.append('file', file)
  return apiFetchFormData<ApiResponse<CapabilityDoc>>(
    '/knowledge-base/upload',
    formData,
  )
}

export function listCapabilityDocs(): Promise<ApiResponse<CapabilityDoc[]>> {
  return apiFetch<ApiResponse<CapabilityDoc[]>>('/knowledge-base/documents')
}

async function getCapabilityDocsForAnalysis(): Promise<CapabilityDoc[]> {
  try {
    const response = await listCapabilityDocs()
    return response.data.length > 0 ? response.data : MOCK_CAPABILITY_DOCS
  } catch {
    return MOCK_CAPABILITY_DOCS
  }
}

export function deleteCapabilityDoc(id: string): Promise<ApiResponse<null>> {
  return apiFetch<ApiResponse<null>>(`/knowledge-base/documents/${id}`, {
    method: 'DELETE',
  })
}

export function getCapabilityLibraryStats(): Promise<
  ApiResponse<CapabilityLibraryStats>
> {
  return apiFetch<ApiResponse<CapabilityLibraryStats>>('/knowledge-base/stats')
}

// F3 — Tender Ingestion
export async function uploadTender(file: File): Promise<ExtractionResult> {
  const response = await apiUpload<ApiResponse<ExtractionResult>>(
    '/tenders/upload',
    file,
  )
  return response.data
}

export async function listTenders(): Promise<TenderSummary[]> {
  const cached = readCache<TenderSummary[]>(storageKey.tenderList(), CACHE_TTL.list)
  const fetchFresh = async () => {
    const response = await apiFetch<ApiResponse<TenderSummary[]>>('/tenders')
    writeCache(storageKey.tenderList(), response.data)
    return response.data
  }
  if (cached) {
    // Revalidate in background but return cached immediately
    void fetchFresh().catch(() => undefined)
    return cached
  }
  return fetchFresh()
}

export async function getTender(tenderId: string): Promise<ExtractionResult> {
  const cached = readCache<ExtractionResult>(storageKey.tender(tenderId))
  if (cached) return cached
  const response = await apiFetch<ApiResponse<ExtractionResult>>(
    `/tenders/${tenderId}`,
  )
  writeCache(storageKey.tender(tenderId), response.data)
  return response.data
}

export async function getTenderWorkspace(
  tenderId: string,
): Promise<TenderWorkspaceData> {
  const fetchFresh = async (): Promise<TenderWorkspaceData> => {
    const response = await apiFetch<ApiResponse<TenderWorkspaceData>>(
      `/tenders/${tenderId}/workspace`,
    )
    const data = response.data
    writeCache(storageKey.tender(tenderId), data.tender)
    if (data.compliance) writeCache(storageKey.compliance(tenderId), data.compliance)
    if (data.score) writeCache(storageKey.score(tenderId), data.score)
    if (data.proposal) writeCache(storageKey.proposal(tenderId), data.proposal)
    return data
  }

  // Serve stale cache immediately for instant render, refresh in background
  const cachedTender = readCache<ExtractionResult>(storageKey.tender(tenderId), CACHE_TTL.tender)
  if (cachedTender) {
    const cachedCompliance = readCache(storageKey.compliance(tenderId))
    const cachedScore = readCache(storageKey.score(tenderId))
    const cachedProposal = readCache(storageKey.proposal(tenderId))
    // Background revalidation — updates state via next render cycle
    void fetchFresh().catch(() => undefined)
    return {
      tender: cachedTender,
      compliance: cachedCompliance as TenderWorkspaceData['compliance'],
      score: cachedScore as TenderWorkspaceData['score'],
      proposal: cachedProposal as TenderWorkspaceData['proposal'],
    }
  }

  return fetchFresh()
}

/** Prefetch workspace data on hover so navigation feels instant. */
export function preloadTenderWorkspace(tenderId: string): void {
  void getTenderWorkspace(tenderId).catch(() => undefined)
}

export async function getTenderExtraction(
  tenderId: string,
): Promise<ExtractionResult> {
  return getTender(tenderId)
}

export async function waitForTenderExtraction(
  tenderId: string,
  maxAttempts = 30,
  delayMs = 2000
): Promise<ExtractionResult> {
  for (let i = 0; i < maxAttempts; i++) {
    const response = await apiFetch<ApiResponse<ExtractionResult>>(`/tenders/${tenderId}`)
    const data = response.data
    writeCache(storageKey.tender(tenderId), data)
    if (data.status !== 'processing') {
      return data
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs))
  }
  throw new Error('Timeout waiting for tender extraction')
}

export async function deleteTender(tenderId: string): Promise<void> {
  await apiFetch<{ success: boolean }>(`/tenders/${tenderId}`, {
    method: 'DELETE',
  })
  removeCache(storageKey.tender(tenderId))
  removeCache(storageKey.compliance(tenderId))
  removeCache(storageKey.score(tenderId))
  removeCache(storageKey.proposal(tenderId))
}

// F4 — Compliance Checker
export async function runComplianceCheck(
  tenderId: string,
  force?: boolean,
): Promise<ComplianceReport> {
  const qs = force ? '?force=true' : ''
  try {
    const res = await apiFetch<ApiResponse<ComplianceReport>>(
      `/tenders/${tenderId}/compliance${qs}`,
      { method: 'POST' },
    )
    writeCache(storageKey.compliance(tenderId), res.data)
    return res.data
  } catch {
    const tender = await getTender(tenderId)
    const docs = await getCapabilityDocsForAnalysis()
    const report = buildComplianceReport(tender, docs)
    writeCache(storageKey.compliance(tenderId), report)
    return report
  }
}

export async function getComplianceResult(
  tenderId: string,
): Promise<ComplianceResult> {
  return getComplianceReport(tenderId)
}

export async function getComplianceReport(
  tenderId: string,
): Promise<ComplianceReport> {
  try {
    const res = await apiFetch<ApiResponse<ComplianceReport>>(
      `/tenders/${tenderId}/compliance`,
    )
    writeCache(storageKey.compliance(tenderId), res.data)
    return res.data
  } catch (err) {
    const cached = readCache<ComplianceReport>(storageKey.compliance(tenderId))
    if (cached) return cached
    if (tenderId === MOCK_COMPLIANCE_REPORT.tender_id) return MOCK_COMPLIANCE_REPORT
    throw err
  }
}

// F5 — Win Probability
export async function runScoring(
  tenderId: string,
  force?: boolean,
): Promise<WinScore> {
  const qs = force ? '?force=true' : ''
  try {
    const res = await apiFetch<ApiResponse<WinScore>>(
      `/tenders/${tenderId}/score${qs}`,
      { method: 'POST' },
    )
    writeCache(storageKey.score(tenderId), res.data)
    return res.data
  } catch {
    const tender = await getTender(tenderId)
    const docs = await getCapabilityDocsForAnalysis()
    const compliance = await runComplianceCheck(tenderId, force)
    const score = buildWinScore(tender, compliance, docs)
    writeCache(storageKey.score(tenderId), score)
    return score
  }
}

export async function getWinScore(tenderId: string): Promise<WinScore> {
  try {
    const res = await apiFetch<ApiResponse<WinScore>>(
      `/tenders/${tenderId}/score`,
    )
    writeCache(storageKey.score(tenderId), res.data)
    return res.data
  } catch (err) {
    const cached = readCache<WinScore>(storageKey.score(tenderId))
    if (cached) return cached
    if (tenderId === MOCK_WIN_SCORE.tender_id) return MOCK_WIN_SCORE
    throw err
  }
}

// F6 — Proposal Generator
export async function generateProposal(
  tenderId: string,
  force?: boolean,
): Promise<ProposalResult> {
  const qs = force ? '?force=true' : ''
  const res = await apiFetch<ApiResponse<ProposalResult>>(
    `/tenders/${tenderId}/proposal/generate${qs}`,
    { method: 'POST' },
  )
  writeCache(storageKey.proposal(tenderId), res.data)
  return res.data
}

export async function getProposal(tenderId: string): Promise<ProposalResult> {
  const cached = readCache<ProposalResult>(storageKey.proposal(tenderId))
  if (cached) return cached
  const res = await apiFetch<ApiResponse<ProposalResult>>(
    `/tenders/${tenderId}/proposal`,
  )
  writeCache(storageKey.proposal(tenderId), res.data)
  return res.data
}

export async function regenerateSection(
  tenderId: string,
  sectionId: string,
): Promise<ProposalSection> {
  const res = await apiFetch<ApiResponse<ProposalSection>>(
    `/tenders/${tenderId}/proposal/${sectionId}/regenerate`,
    { method: 'POST' },
  )
  removeCache(storageKey.proposal(tenderId))
  return res.data
}

export async function updateProposalSection(
  tenderId: string,
  sectionId: string,
  draft: string,
): Promise<ProposalSection> {
  const res = await apiFetch<ApiResponse<ProposalSection>>(
    `/tenders/${tenderId}/proposal/${sectionId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ draft }),
    },
  )
  removeCache(storageKey.proposal(tenderId))
  return res.data
}

// F7 — Export
export function exportToDocx(tenderId: string): Promise<Blob> {
  return apiBlob(`/tenders/${tenderId}/proposal/export/docx`)
}

export function exportToPdf(tenderId: string): Promise<Blob> {
  return apiBlob(`/tenders/${tenderId}/proposal/export/pdf`)
}
