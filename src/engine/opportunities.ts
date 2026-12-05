import type {
  AnalyticalStatus,
  CommercialEvidence,
  MarketNeed,
  Megatrend,
  MomentumAnalysis,
  ResearchOpportunity,
  Subtrend,
  TechnologyCluster,
  TechnologyDomain,
} from '../types/foresight';

export interface ResolvedS03Context {
  cluster: TechnologyCluster | null;
  domain: TechnologyDomain | null;
  megatrend: Megatrend | null;
  subtrend: Subtrend | null;
  marketNeed: MarketNeed | null;
  siblingClusters: TechnologyCluster[];
  wasDefaultedFromDomain: boolean;
}

export interface OpportunityCardViewModel {
  id: string;
  clusterId: string;
  eyebrow: string;
  researchSubjectArea: string;
  commercialProblem: string;
  isCommercialProblemMissing: boolean;
  potentialResearchDirection: string;
  isResearchDirectionMissing: boolean;
  patentContextSummary: string;
  patentContextCaveat: string;
  isPatentContextUnavailable: boolean;
  linkedEvidenceIds: string[];
  linkedEvidence: CommercialEvidence[];
  missingEvidenceIds: string[];
  barriersSummary: string;
  technicalLimitations: string[];
  isBarriersMissing: boolean;
  informationGaps: string[];
  isInformationGapMissing: boolean;
  recommendedNextInvestigations: string[];
  isNextInvestigationMissing: boolean;
  sourceId: string;
  sourceMode: ResearchOpportunity['sourceMode'];
  coverage: string;
  retrievalDate: string;
  isSyntheticHypothesis: true;
}

export interface ClusterPatentSummaryStrip {
  totalFamiliesText: string;
  cagrText: string;
  cagrStatus: AnalyticalStatus;
  latestYoyText: string;
  analysisPeriodText: string;
  completenessNote: string | null;
  isUnavailable: boolean;
}

function capitalizeFirst(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function ensureSentence(text: string): string {
  const cap = capitalizeFirst(text);
  if (!cap) return '';
  return /[.!?]$/.test(cap) ? cap : `${cap}.`;
}

/**
 * Resolves the active cluster for S03 independently of whether S02 has been visited.
 * If a domain is selected without an explicit cluster, defaults cleanly to its first cluster.
 */
export function resolveEffectiveCluster(
  clusters: TechnologyCluster[],
  selectedClusterId: string | null,
  selectedDomainId: string | null
): { cluster: TechnologyCluster | null; wasDefaultedFromDomain: boolean } {
  if (selectedClusterId) {
    const exact = clusters.find((c) => c.id === selectedClusterId) ?? null;
    if (exact) {
      return { cluster: exact, wasDefaultedFromDomain: false };
    }
  }

  if (selectedDomainId) {
    const firstInDomain =
      clusters.find((c) => c.domainId === selectedDomainId) ?? null;
    if (firstInDomain) {
      return { cluster: firstInDomain, wasDefaultedFromDomain: true };
    }
  }

  return { cluster: null, wasDefaultedFromDomain: false };
}

/**
 * Resolves the full domain, megatrend, subtrend, market need, and sibling cluster context
 * for S03 using shared data collections.
 */
export function resolveS03ClusterContext(params: {
  clusters: TechnologyCluster[];
  domains: TechnologyDomain[];
  megatrends: Megatrend[];
  subtrends: Subtrend[];
  marketNeeds: MarketNeed[];
  selectedClusterId: string | null;
  selectedDomainId: string | null;
}): ResolvedS03Context {
  const { cluster, wasDefaultedFromDomain } = resolveEffectiveCluster(
    params.clusters,
    params.selectedClusterId,
    params.selectedDomainId
  );

  if (!cluster) {
    return {
      cluster: null,
      domain: null,
      megatrend: null,
      subtrend: null,
      marketNeed: null,
      siblingClusters: [],
      wasDefaultedFromDomain: false,
    };
  }

  const domain = params.domains.find((d) => d.id === cluster.domainId) ?? null;
  const megatrend = domain
    ? params.megatrends.find((m) => m.id === domain.megatrendId) ?? null
    : null;
  const subtrend = domain
    ? params.subtrends.find((s) => s.id === domain.subtrendId) ?? null
    : null;
  const marketNeed = domain
    ? params.marketNeeds.find((n) => n.id === domain.marketNeedId) ?? null
    : null;
  const siblingClusters = domain
    ? params.clusters.filter((c) => c.domainId === domain.id)
    : [];

  return {
    cluster,
    domain,
    megatrend,
    subtrend,
    marketNeed,
    siblingClusters,
    wasDefaultedFromDomain,
  };
}

/**
 * Retrieves opportunity records strictly by cluster ID only.
 * Date-range changes never filter out opportunity records.
 */
export function selectOpportunitiesByCluster(
  allOpportunities: ResearchOpportunity[],
  clusterId: string | null
): ResearchOpportunity[] {
  if (!clusterId) return [];
  return allOpportunities.filter((opp) => opp.clusterId === clusterId);
}

/**
 * Formats the S03 summary strip KPIs directly from shared momentum calculations.
 */
export function buildClusterPatentSummaryStrip(
  momentum: MomentumAnalysis | null,
  startYear: number,
  endYear: number
): ClusterPatentSummaryStrip {
  const analysisPeriodText = `${startYear}–${endYear}`;

  if (
    !momentum ||
    !momentum.enrichedSeries.some((p) => p.includedInAnalyticalPeriod)
  ) {
    return {
      totalFamiliesText: 'Unavailable',
      cagrText: 'Unavailable',
      cagrStatus: 'Grey',
      latestYoyText: 'Unavailable',
      analysisPeriodText,
      completenessNote:
        'Patent family series unavailable for this window — marked for investigation.',
      isUnavailable: true,
    };
  }

  const totalFamiliesText = momentum.effectiveTotalFamilies.toLocaleString();
  const cagrText =
    momentum.effectiveCagrPct !== null
      ? `${momentum.effectiveCagrPct.toFixed(1)}%`
      : 'Unavailable';
  const latestYoyText =
    momentum.latestYoyPct !== null
      ? `${momentum.latestYoyPct.toFixed(1)}%`
      : 'Unavailable';

  const cautionYears = momentum.effectivePeriod.potentiallyIncompleteYears;
  const excludedYears = momentum.effectivePeriod.excludedYears;

  let completenessNote: string | null = null;
  if (momentum.effectiveCagrPct === null) {
    completenessNote =
      'CAGR unavailable for selected range (requires ≥2 years with non-zero base).';
  } else if (excludedYears.length > 0) {
    completenessNote = `Excludes materially incomplete ${excludedYears.join(', ')} counts.`;
  } else if (cautionYears.length > 0) {
    completenessNote = `Includes caution years ${cautionYears.join(', ')} (synthetic demo).`;
  }

  return {
    totalFamiliesText,
    cagrText,
    cagrStatus: momentum.status,
    latestYoyText,
    analysisPeriodText,
    completenessNote,
    isUnavailable: false,
  };
}

/**
 * Deterministically transforms a synthetic ResearchOpportunity and its linked shared records
 * into an S03 hypothesis card view-model. Never infers novelty, patentability, or white space
 * from aggregate patent counts, and explicitly marks missing fields for investigation.
 */
export function buildOpportunityCardViewModel(
  opportunity: ResearchOpportunity,
  allCommercialEvidence: CommercialEvidence[],
  momentum: MomentumAnalysis | null,
  startYear: number,
  endYear: number
): OpportunityCardViewModel {
  const evidenceById = new Map<string, CommercialEvidence>();
  for (const record of allCommercialEvidence) {
    evidenceById.set(record.id, record);
  }

  const linkedEvidence: CommercialEvidence[] = [];
  const missingEvidenceIds: string[] = [];

  for (const id of opportunity.evidenceIds) {
    const match = evidenceById.get(id);
    if (match) {
      linkedEvidence.push(match);
    } else {
      missingEvidenceIds.push(id);
    }
  }

  // Commercial problem derived deterministically from linked Need / Demand records
  const needAndDemand = linkedEvidence.filter(
    (e) => e.kind === 'Need' || e.kind === 'Demand'
  );
  const isCommercialProblemMissing = needAndDemand.length === 0;
  const commercialProblem = !isCommercialProblemMissing
    ? needAndDemand.map((e) => ensureSentence(e.statement)).join(' ')
    : 'Commercial problem not documented in linked synthetic records — marked for investigation.';

  // Potential research direction from opportunity record
  const cleanedDirection = opportunity.ipDirection.trim();
  const isResearchDirectionMissing = cleanedDirection.length === 0;
  const potentialResearchDirection = !isResearchDirectionMissing
    ? ensureSentence(cleanedDirection)
    : 'Potential research direction not specified — marked for investigation.';

  // Cluster-level patent context (aggregate counts only; never infer novelty/patentability/white space)
  const hasPatentSeries = Boolean(
    momentum && momentum.enrichedSeries.some((p) => p.includedInAnalyticalPeriod)
  );
  let patentContextSummary: string;
  if (!hasPatentSeries || !momentum) {
    patentContextSummary = `Cluster patent activity unavailable for ${startYear}–${endYear} — marked for investigation.`;
  } else {
    const total = momentum.effectiveTotalFamilies.toLocaleString();
    const cagrPart =
      momentum.effectiveCagrPct !== null
        ? `${momentum.effectiveCagrPct.toFixed(1)}% CAGR`
        : 'CAGR unavailable';
    const yoyPart =
      momentum.latestYoyPct !== null
        ? `${momentum.latestYoyPct.toFixed(1)}% latest YoY`
        : 'latest YoY unavailable';
    patentContextSummary = `${total} patent families (${startYear}–${endYear}) · ${cagrPart} · ${yoyPart}.`;
  }

  const patentContextCaveat =
    'Aggregate cluster counts only — do not infer novelty, patentability, or white space.';

  // Barriers derived deterministically from linked Barrier records + technical limitations
  const linkedBarriers = linkedEvidence.filter((e) => e.kind === 'Barrier');
  const cleanedLimitations = opportunity.competitiveTechnicalLimitations
    .map((item) => item.trim())
    .filter(Boolean);

  const isBarriersMissing =
    linkedBarriers.length === 0 && cleanedLimitations.length === 0;
  const barriersSummary =
    linkedBarriers.length > 0
      ? linkedBarriers.map((b) => ensureSentence(b.statement)).join(' ')
      : cleanedLimitations.length > 0
        ? cleanedLimitations[0]
        : 'Commercial and technical barriers not documented — marked for investigation.';

  // Information gaps (explicitly mark missing info for investigation)
  const cleanedGaps = opportunity.informationGaps
    .map((g) => g.trim())
    .filter(Boolean);
  const fallbackEvidenceGaps =
    cleanedGaps.length === 0
      ? linkedEvidence
          .map((e) => e.informationGap.trim())
          .filter(Boolean)
      : [];
  const resolvedGaps =
    cleanedGaps.length > 0 ? cleanedGaps : fallbackEvidenceGaps;
  const isInformationGapMissing = resolvedGaps.length === 0;
  const informationGaps = !isInformationGapMissing
    ? resolvedGaps
    : ['Missing technical and commercial validation data — marked for investigation.'];

  // Recommended next investigations
  const cleanedNext = opportunity.recommendedNextInvestigations
    .map((step) => step.trim())
    .filter(Boolean);
  const isNextInvestigationMissing = cleanedNext.length === 0;
  const recommendedNextInvestigations = !isNextInvestigationMissing
    ? cleanedNext
    : ['Define targeted technical and prior-art validation steps — marked for investigation.'];

  return {
    id: opportunity.id,
    clusterId: opportunity.clusterId,
    eyebrow: `${opportunity.id} / SYNTHETIC HYPOTHESIS`,
    researchSubjectArea: opportunity.title,
    commercialProblem,
    isCommercialProblemMissing,
    potentialResearchDirection,
    isResearchDirectionMissing,
    patentContextSummary,
    patentContextCaveat,
    isPatentContextUnavailable: !hasPatentSeries,
    linkedEvidenceIds: opportunity.evidenceIds,
    linkedEvidence,
    missingEvidenceIds,
    barriersSummary,
    technicalLimitations: cleanedLimitations,
    isBarriersMissing,
    informationGaps,
    isInformationGapMissing,
    recommendedNextInvestigations,
    isNextInvestigationMissing,
    sourceId: opportunity.sourceId,
    sourceMode: opportunity.sourceMode,
    coverage: opportunity.coverage,
    retrievalDate: opportunity.retrievalDate,
    isSyntheticHypothesis: true,
  };
}
