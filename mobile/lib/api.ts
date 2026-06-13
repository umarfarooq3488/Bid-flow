/**
 * BidFlow Mobile — API Client
 *
 * All API calls go through this file. Same function signatures as the
 * web version, adapted for React Native / Expo.
 *
 * The ONLY exceptions are the two multipart file-upload calls
 * (uploadTenderDocument and uploadCapabilityDocument), which use
 * FormData with fetch directly — documented below.
 */

import { API_BASE_URL } from '../constants/api';
import type {
  ApiResponse,
  Tender,
  ComplianceResult,
  WinScore,
  ProposalResult,
  ProposalSection,
  CapabilityDocument,
  WorkspaceData,
} from './types';

// ─── Core Fetch Wrapper ──────────────────────────────────────────────

function buildHeaders(
  headers?: RequestInit['headers'],
  includeJsonContentType = true
): RequestInit['headers'] {
  return {
    ...(includeJsonContentType ? { 'Content-Type': 'application/json' } : {}),
    ...headers,
  };
}

async function apiFetch<T>(
  path: string,
  options?: RequestInit
): Promise<ApiResponse<T>> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: buildHeaders(options?.headers),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(
      errorBody?.error || `API request failed: ${response.status}`
    );
  }

  return response.json() as Promise<ApiResponse<T>>;
}

// ─── Tender Endpoints ────────────────────────────────────────────────

/** Fetch all tenders for the authenticated user */
export async function getTenders(): Promise<ApiResponse<Tender[]>> {
  return apiFetch<Tender[]>('/tenders');
}

/** Fetch a single tender by ID */
export async function getTender(
  tenderId: string
): Promise<ApiResponse<Tender>> {
  return apiFetch<Tender>(`/tenders/${tenderId}`);
}

/**
 * Upload a tender document (PDF/DOCX) for extraction.
 *
 * EXCEPTION: This is a multipart file upload — uses FormData with fetch
 * directly instead of the apiFetch wrapper. This is the only way to
 * handle file uploads in React Native.
 */
export async function uploadTenderDocument(
  fileUri: string,
  fileName: string,
  mimeType: string
): Promise<ApiResponse<Tender>> {
  const formData = new FormData();
  formData.append('file', {
    uri: fileUri,
    name: fileName,
    type: mimeType,
  } as unknown as Blob);

  const response = await fetch(`${API_BASE_URL}/tenders/upload`, {
    method: 'POST',
    // Content-Type is set automatically for FormData
    headers: buildHeaders(undefined, false),
    body: formData,
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(
      errorBody?.error || `Upload failed: ${response.status}`
    );
  }

  return response.json() as Promise<ApiResponse<Tender>>;
}

/** Delete a tender */
export async function deleteTender(
  tenderId: string
): Promise<ApiResponse<{ deleted: boolean }>> {
  return apiFetch<{ deleted: boolean }>(`/tenders/${tenderId}`, {
    method: 'DELETE',
  });
}

// ─── Compliance Endpoints ────────────────────────────────────────────

/** Run compliance check for a tender */
export async function runComplianceCheck(
  tenderId: string
): Promise<ApiResponse<ComplianceResult>> {
  return apiFetch<ComplianceResult>(`/tenders/${tenderId}/compliance`, {
    method: 'POST',
  });
}

/** Get existing compliance results */
export async function getComplianceResults(
  tenderId: string
): Promise<ApiResponse<ComplianceResult>> {
  return apiFetch<ComplianceResult>(`/tenders/${tenderId}/compliance`);
}

/** Export compliance results as CSV */
export async function exportComplianceCsv(
  tenderId: string
): Promise<string> {
  const response = await fetch(
    `${API_BASE_URL}/tenders/${tenderId}/compliance/export`,
    {
      headers: buildHeaders(undefined, false),
    }
  );

  if (!response.ok) {
    throw new Error(`Export failed: ${response.status}`);
  }

  return response.text();
}

// ─── Win Score Endpoints ─────────────────────────────────────────────

/** Calculate win score for a tender */
export async function calculateWinScore(
  tenderId: string
): Promise<ApiResponse<WinScore>> {
  return apiFetch<WinScore>(`/tenders/${tenderId}/score`, {
    method: 'POST',
  });
}

/** Get existing win score */
export async function getWinScore(
  tenderId: string
): Promise<ApiResponse<WinScore>> {
  return apiFetch<WinScore>(`/tenders/${tenderId}/score`);
}

// ─── Proposal Endpoints ─────────────────────────────────────────────

/** Generate proposal for a tender */
export async function generateProposal(
  tenderId: string
): Promise<ApiResponse<ProposalResult>> {
  return apiFetch<ProposalResult>(`/tenders/${tenderId}/proposal/generate`, {
    method: 'POST',
  });
}

/** Get existing proposal */
export async function getProposal(
  tenderId: string
): Promise<ApiResponse<ProposalResult>> {
  return apiFetch<ProposalResult>(`/tenders/${tenderId}/proposal`);
}

/** Update a single proposal section */
export async function updateProposalSection(
  tenderId: string,
  sectionId: string,
  draft: string
): Promise<ApiResponse<ProposalSection>> {
  return apiFetch<ProposalSection>(
    `/tenders/${tenderId}/proposal/${sectionId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ draft }),
    }
  );
}

/** Regenerate a single proposal section */
export async function regenerateProposalSection(
  tenderId: string,
  sectionId: string
): Promise<ApiResponse<ProposalSection>> {
  return apiFetch<ProposalSection>(
    `/tenders/${tenderId}/proposal/${sectionId}/regenerate`,
    {
      method: 'POST',
    }
  );
}

/** Export proposal as DOCX — returns the download URL or blob */
export async function exportProposalDocx(
  tenderId: string
): Promise<Response> {
  const response = await fetch(
    `${API_BASE_URL}/tenders/${tenderId}/proposal/export?format=docx`,
    {
      headers: buildHeaders(undefined, false),
    }
  );

  if (!response.ok) {
    throw new Error(`Export failed: ${response.status}`);
  }

  return response;
}

/** Export proposal as PDF — returns the download URL or blob */
export async function exportProposalPdf(
  tenderId: string
): Promise<Response> {
  const response = await fetch(
    `${API_BASE_URL}/tenders/${tenderId}/proposal/export?format=pdf`,
    {
      headers: buildHeaders(undefined, false),
    }
  );

  if (!response.ok) {
    throw new Error(`Export failed: ${response.status}`);
  }

  return response;
}

// ─── Capability Library Endpoints ────────────────────────────────────

/** Get all capability documents */
export async function getCapabilityDocuments(): Promise<
  ApiResponse<CapabilityDocument[]>
> {
  return apiFetch<CapabilityDocument[]>('/rag/knowledge-base');
}

/**
 * Upload a capability document (PDF/DOCX).
 *
 * EXCEPTION: This is a multipart file upload — uses FormData with fetch
 * directly instead of the apiFetch wrapper. This is the only way to
 * handle file uploads in React Native.
 */
export async function uploadCapabilityDocument(
  fileUri: string,
  fileName: string,
  mimeType: string
): Promise<ApiResponse<CapabilityDocument>> {
  const formData = new FormData();
  formData.append('file', {
    uri: fileUri,
    name: fileName,
    type: mimeType,
  } as unknown as Blob);

  const response = await fetch(`${API_BASE_URL}/rag/knowledge-base/upload`, {
    method: 'POST',
    headers: buildHeaders(undefined, false),
    body: formData,
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(
      errorBody?.error || `Upload failed: ${response.status}`
    );
  }

  return response.json() as Promise<ApiResponse<CapabilityDocument>>;
}

/** Delete a capability document */
export async function deleteCapabilityDocument(
  documentId: string
): Promise<ApiResponse<{ deleted: boolean }>> {
  return apiFetch<{ deleted: boolean }>(
    `/rag/knowledge-base/${documentId}`,
    {
      method: 'DELETE',
    }
  );
}

// ─── Workspace Endpoint ──────────────────────────────────────────────

/** Get full workspace data for a tender — single API call */
export async function getWorkspace(
  tenderId: string
): Promise<ApiResponse<WorkspaceData>> {
  return apiFetch<WorkspaceData>(`/tenders/${tenderId}/workspace`);
}
