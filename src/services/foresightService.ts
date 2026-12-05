import { SYNTHETIC_SEED_STORE } from '../data/seedData';
import {
  SOURCE_REGISTER,
  SOURCE_REGISTER_DISCLAIMER,
} from '../data/sourceRegister';
import { createDefaultDecisionScaffold } from '../engine/decision';
import type {
  BigQueryConnectivityReport,
  CommercialEvidence,
  DecisionModelState,
  Ds01PdfCacheMetadata,
  GroundingAttribution,
  MarketNeed,
  Megatrend,
  PatentDatasetRecord,
  ResearchOpportunity,
  RuntimeDiagnosticsSnapshot,
  SourceRegisterEntry,
  Subtrend,
  TechnologyCluster,
  TechnologyDomain,
  WipoImportedDataset,
} from '../types/foresight';

export interface MegatrendReferencePayload {
  megatrends: Megatrend[];
  subtrends: Subtrend[];
  marketNeeds: MarketNeed[];
}

export interface DomainsAndClustersPayload {
  domains: TechnologyDomain[];
  clusters: TechnologyCluster[];
}

export interface SourceRegisterPayload {
  entries: SourceRegisterEntry[];
  disclaimer: string;
}

export interface LiveSourcesStatusResponse {
  entries: SourceRegisterEntry[];
  bigqueryReport: BigQueryConnectivityReport;
  runtimeDiagnostics?: RuntimeDiagnosticsSnapshot;
  geminiConfigured: boolean;
  wipoImported: WipoImportedDataset | null;
  ds01PdfCache: Ds01PdfCacheMetadata | null;
  checkedAt: string;
}

export interface LiveSearchResponse {
  query: string;
  megatrends: Megatrend[];
  subtrends: Subtrend[];
  marketNeeds: MarketNeed[];
  domains: TechnologyDomain[];
  clusters: TechnologyCluster[];
  patentDatasets: Record<string, PatentDatasetRecord>;
  diagnostics: {
    bigqueryConnected: boolean;
    bigqueryDataRetrieved: boolean;
    bigqueryError: string | null;
    bigqueryReport: BigQueryConnectivityReport | null;
    megatrendMode: 'live' | 'reference';
    classificationSource: string;
  };
  retrievedAt: string;
  cached: boolean;
  cachedAt?: string;
}

export interface LiveCommercialEvidenceResponse {
  evidence: CommercialEvidence[];
  attribution: GroundingAttribution;
  cached: boolean;
  retrievedAt?: string;
  cachedAt?: string;
}

export interface LiveOpportunitiesResponse {
  opportunities: ResearchOpportunity[];
  cached: boolean;
  retrievedAt?: string;
  cachedAt?: string;
}

// ============================================================================
// Preserved P00–P04 Synthetic Async Services
// ============================================================================

export async function fetchMegatrendReferenceData(): Promise<MegatrendReferencePayload> {
  return {
    megatrends: SYNTHETIC_SEED_STORE.megatrends,
    subtrends: SYNTHETIC_SEED_STORE.subtrends,
    marketNeeds: SYNTHETIC_SEED_STORE.marketNeeds,
  };
}

export async function fetchDomainsAndClusters(): Promise<DomainsAndClustersPayload> {
  return {
    domains: SYNTHETIC_SEED_STORE.domains,
    clusters: SYNTHETIC_SEED_STORE.clusters,
  };
}

export async function fetchHistoricalPatentActivity(
  clusterId: string
): Promise<PatentDatasetRecord | null> {
  return SYNTHETIC_SEED_STORE.patentDatasets[clusterId] ?? null;
}

export async function fetchAllHistoricalPatentActivity(): Promise<
  Record<string, PatentDatasetRecord>
> {
  return SYNTHETIC_SEED_STORE.patentDatasets;
}

export async function fetchCommercialEvidence(
  clusterId?: string
): Promise<CommercialEvidence[]> {
  if (!clusterId) {
    return SYNTHETIC_SEED_STORE.commercialEvidence;
  }
  return SYNTHETIC_SEED_STORE.commercialEvidence.filter(
    (item) => item.clusterId === clusterId
  );
}

export async function fetchResearchOpportunities(
  clusterId?: string
): Promise<ResearchOpportunity[]> {
  if (!clusterId) {
    return SYNTHETIC_SEED_STORE.researchOpportunities;
  }
  return SYNTHETIC_SEED_STORE.researchOpportunities.filter(
    (item) => item.clusterId === clusterId
  );
}

export async function fetchSourceRegister(): Promise<SourceRegisterPayload> {
  return {
    entries: SOURCE_REGISTER,
    disclaimer: SOURCE_REGISTER_DISCLAIMER,
  };
}

export async function fetchDecisionModelAssessment(
  _clusterId: string | null
): Promise<DecisionModelState> {
  return createDefaultDecisionScaffold();
}

// ============================================================================
// P05 Live Intelligence Server API Services
// ============================================================================

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errObj = data as { error?: string; errorMessage?: string } | null;
    throw new Error(
      errObj?.error ||
        errObj?.errorMessage ||
        `Live intelligence service returned HTTP ${response.status}.`
    );
  }
  return data as T;
}

export async function fetchLiveSourcesStatus(
  probe = false
): Promise<LiveSourcesStatusResponse> {
  const url = probe ? '/api/sources/status?probe=true' : '/api/sources/status';
  const res = await fetch(url);
  return parseJsonOrThrow<LiveSourcesStatusResponse>(res);
}

export async function runBigQueryConnectivityTest(): Promise<
  BigQueryConnectivityReport & { cacheInvalidated?: boolean }
> {
  const res = await fetch('/api/bigquery/test', { method: 'POST' });
  const text = await res.text();
  const parsed = text
    ? (JSON.parse(text) as BigQueryConnectivityReport & { cacheInvalidated?: boolean })
    : null;
  if (!parsed) {
    throw new Error(`BigQuery connectivity test returned HTTP ${res.status}.`);
  }
  return parsed;
}

export async function executeLiveTechnologySearch(
  params: {
    query: string;
    startYear: number;
    endYear: number;
    forceRefresh?: boolean;
  },
  signal?: AbortSignal
): Promise<LiveSearchResponse> {
  const res = await fetch('/api/live/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal,
  });
  return parseJsonOrThrow<LiveSearchResponse>(res);
}

export async function fetchLiveCommercialEvidence(
  params: {
    clusterId: string;
    clusterName: string;
    domainName: string;
    cpcCodes: string[];
    startYear?: number;
    endYear?: number;
    forceRefresh?: boolean;
  },
  signal?: AbortSignal
): Promise<LiveCommercialEvidenceResponse> {
  const res = await fetch('/api/live/commercial-evidence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal,
  });
  return parseJsonOrThrow<LiveCommercialEvidenceResponse>(res);
}

export async function generateLiveResearchOpportunities(
  params: {
    clusterId: string;
    clusterName: string;
    domainName: string;
    megatrendName: string;
    marketNeedName: string;
    cpcCodes: string[];
    startYear: number;
    endYear: number;
    patentDataset: PatentDatasetRecord | null;
    commercialEvidence: CommercialEvidence[];
    forceRefresh?: boolean;
  },
  signal?: AbortSignal
): Promise<LiveOpportunitiesResponse> {
  const res = await fetch('/api/live/opportunities', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal,
  });
  return parseJsonOrThrow<LiveOpportunitiesResponse>(res);
}

export async function uploadWipoFallbackFile(params: {
  fileName: string;
  contentBase64?: string;
  textContent?: string;
}): Promise<{ dataset: WipoImportedDataset }> {
  const res = await fetch('/api/wipo/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow<{ dataset: WipoImportedDataset }>(res);
}

export async function fetchDs01PdfStatus(): Promise<Ds01PdfCacheMetadata> {
  const res = await fetch('/api/reference/ds01/status');
  return parseJsonOrThrow<Ds01PdfCacheMetadata>(res);
}

export async function refreshDs01PdfCache(): Promise<Ds01PdfCacheMetadata> {
  const res = await fetch('/api/reference/ds01/refresh', { method: 'POST' });
  return parseJsonOrThrow<Ds01PdfCacheMetadata>(res);
}

// ============================================================================
// P06 — Optional Experimental F07: Gemini Decision 1 API Services
// ============================================================================

export interface DecisionAssessClientRequest {
  domainName: string;
  clusterId?: string;
  clusterName: string;
  megatrendName: string;
  marketNeedName: string;
  dataMode: 'live' | 'synthetic';
  patentSummary: {
    analysisPeriod?: string;
    totalFamiliesText?: string;
    cagrText?: string;
    latestYoyText?: string;
    completenessNote?: string | null;
    isUnavailable?: boolean;
  };
  commercialEvidence: Array<{
    id: string;
    kind: string;
    statement: string;
    implicationNote?: string;
    informationGap?: string;
    direction?: string;
  }>;
  opportunities: Array<{
    id: string;
    title: string;
    commercialProblem?: string;
    researchDirection?: string;
    barriers?: string[];
    contradictoryEvidence?: string[];
    informationGaps?: string[];
    recommendedNextInvestigations?: string[];
    linkedEvidenceIds?: string[];
  }>;
  forceRefresh?: boolean;
}

export interface DecisionExplainClientRequest {
  domainName: string;
  clusterName: string;
  weightModeLabel: string;
  rankings: import('../shared/decision/decisionCalculations').DecisionWeightedRankingRow[];
  sensitivity: import('../shared/decision/decisionCalculations').DecisionSensitivityResult | null;
}

export async function assessDecision1(
  params: DecisionAssessClientRequest,
  signal?: AbortSignal
): Promise<import('../shared/decision/decisionCalculations').DecisionAssessApiResponse> {
  const res = await fetch('/api/decisions/assess', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal,
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (parsed && typeof parsed === 'object' && 'available' in parsed) {
    return parsed as import('../shared/decision/decisionCalculations').DecisionAssessApiResponse;
  }

  const errObj = parsed as { error?: string } | null;
  return {
    available: false,
    model: 'gemini-decision-1',
    error:
      errObj?.error ||
      `Decision 1 assessment service returned HTTP ${res.status}.`,
  };
}

export async function explainDecision1(
  params: DecisionExplainClientRequest,
  signal?: AbortSignal
): Promise<import('../shared/decision/decisionCalculations').DecisionExplanationResponse> {
  const res = await fetch('/api/decisions/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal,
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (parsed && typeof parsed === 'object' && 'available' in parsed) {
    return parsed as import('../shared/decision/decisionCalculations').DecisionExplanationResponse;
  }

  const errObj = parsed as { error?: string } | null;
  return {
    available: false,
    model: 'gemini-4-hydrogen',
    label:
      'AI-Generated Interpretation (Generative Gemini) — separate from Decision 1 probabilities',
    error:
      errObj?.error ||
      `Decision interpretation service returned HTTP ${res.status}.`,
  };
}

