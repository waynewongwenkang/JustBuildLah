import type {
  EvidenceRetrievalStatus,
  PatentDatasetRecord,
  ServiceAvailabilityState,
} from '../types/foresight';

export interface OpportunitySynthesisGateResult {
  canExecute: boolean;
  reason:
    | 'ready_with_evidence'
    | 'ready_evidence_failed_disclose'
    | 'ready_evidence_empty_disclose'
    | 'blocked_evidence_pending'
    | 'needs_evidence_fetch_first';
  patentContextAvailable: boolean;
  statusMessage: string;
}

/**
 * P05R3 Section 6 Guard:
 * Ensures DS09 research opportunity synthesis NEVER executes prematurely while
 * required DS07 commercial evidence retrieval is still pending, and clearly
 * distinguishes pending retrieval, failed retrieval, and missing evidence.
 */
export function evaluateOpportunitySynthesisGate(params: {
  evidenceStatus: EvidenceRetrievalStatus;
  evidenceCount: number;
  patentDataset: PatentDatasetRecord | null;
}): OpportunitySynthesisGateResult {
  const patentContextAvailable = Boolean(
    params.patentDataset &&
      params.patentDataset.sourceMode !== 'unavailable' &&
      params.patentDataset.series.length > 0
  );

  if (params.evidenceStatus === 'pending') {
    return {
      canExecute: false,
      reason: 'blocked_evidence_pending',
      patentContextAvailable,
      statusMessage:
        'Waiting for commercial evidence retrieval (DS07) to complete before synthesising research hypotheses (DS09).',
    };
  }

  if (params.evidenceStatus === 'idle' && params.evidenceCount === 0) {
    return {
      canExecute: false,
      reason: 'needs_evidence_fetch_first',
      patentContextAvailable,
      statusMessage:
        'Retrieving grounded commercial evidence (DS07) before running opportunity synthesis (DS09).',
    };
  }

  if (params.evidenceStatus === 'failed') {
    return {
      canExecute: true,
      reason: 'ready_evidence_failed_disclose',
      patentContextAvailable,
      statusMessage:
        'Commercial evidence retrieval failed; DS09 will surface insufficient-evidence disclosure rather than inventing claims.',
    };
  }

  if (params.evidenceCount === 0) {
    return {
      canExecute: true,
      reason: 'ready_evidence_empty_disclose',
      patentContextAvailable,
      statusMessage:
        'No grounded commercial evidence returned; DS09 will evaluate remaining verified signals or mark insufficient evidence.',
    };
  }

  return {
    canExecute: true,
    reason: 'ready_with_evidence',
    patentContextAvailable,
    statusMessage: patentContextAvailable
      ? 'Ready to synthesise DS09 hypotheses using verified patent metrics and DS07 commercial evidence.'
      : 'Ready to synthesise DS09 hypotheses using verified DS07 commercial evidence (missing patent context will be disclosed).',
  };
}

/**
 * Determines whether cached live assessments must be invalidated because BigQuery
 * transitioned from unavailable/disconnected to connected.
 */
export function shouldInvalidateCachesOnReconnect(
  previousConnected: boolean | null | undefined,
  nextConnected: boolean
): boolean {
  return !previousConnected && nextConnected;
}

/**
 * Maps current active mode & server availability into P05R3 provenance display label.
 */
export function deriveCurrentDataProvenanceLabel(params: {
  isLiveMode: boolean;
  bigqueryAvailabilityState: ServiceAvailabilityState | null;
  hasLiveCachedSearch: boolean;
  hasLiveSearchData: boolean;
}): 'Live' | 'Cached Real' | 'Reference' | 'Synthetic' | 'Unavailable' {
  if (!params.isLiveMode) return 'Synthetic';
  if (params.bigqueryAvailabilityState === 'live_data_retrieved') return 'Live';
  if (
    params.hasLiveCachedSearch ||
    params.bigqueryAvailabilityState === 'cached_real_data_available'
  ) {
    return 'Cached Real';
  }
  if (params.hasLiveSearchData) return 'Reference';
  if (
    params.bigqueryAvailabilityState === 'permission_denied' ||
    params.bigqueryAvailabilityState === 'api_unavailable' ||
    params.bigqueryAvailabilityState === 'not_configured' ||
    params.bigqueryAvailabilityState === 'retrieval_failed'
  ) {
    return 'Unavailable';
  }
  return 'Reference';
}
