import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { ClusterEmptyPrompt } from '../components/ClusterEmptyPrompt';
import { DecisionWeightingPanel } from '../components/DecisionWeightingPanel';
import { STATUS_META } from '../components/StatusIndicator';
import {
  buildClusterPatentSummaryStrip,
  buildOpportunityCardViewModel,
  resolveS03ClusterContext,
  selectOpportunitiesByCluster,
} from '../engine/opportunities';
import { useInvestigation } from '../state/InvestigationContext';
import type { CommercialEvidenceKind } from '../types/foresight';

interface S03InsightsProps {
  onOpenSources?: () => void;
}

const EVIDENCE_KIND_META: Record<
  CommercialEvidenceKind,
  { label: string; dotColor: string; textColor: string; bgColor: string }
> = {
  Need: {
    label: 'Market need',
    dotColor: '#74D99F',
    textColor: '#74D99F',
    bgColor: 'rgba(116, 217, 159, 0.10)',
  },
  Demand: {
    label: 'Demand signal',
    dotColor: '#74D99F',
    textColor: '#74D99F',
    bgColor: 'rgba(116, 217, 159, 0.10)',
  },
  Barrier: {
    label: 'Barrier',
    dotColor: '#E5B567',
    textColor: '#E5B567',
    bgColor: 'rgba(229, 181, 103, 0.10)',
  },
};

const MAX_COLLAPSED_BULLETS = 2;

function capitalizeFirst(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function isSafeExternalUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Extracts an evidence reference ID (e.g., CE-LIVE-03, CE03) from a contradictory signal
 * string so the badge and calm regular body text render cleanly without shouting in red.
 */
function parseContradictorySignal(raw: string): {
  refCode: string | null;
  body: string;
} {
  let text = raw.trim().replace(/^contradictory(?:\s+signal|\s+evidence)?\s*[:\-–—]\s*/i, '');
  const idMatch = text.match(
    /^(?:\[?\s*)?((?:CE-LIVE-\d+|CE-\d+|CE\d+))(?:\s*\]?)\s*(?:[:\-–—·]\s*|\s+)/i
  );
  if (idMatch) {
    const refCode = idMatch[1].toUpperCase();
    const remainder = text.slice(idMatch[0].length).trim();
    return {
      refCode,
      body: remainder ? capitalizeFirst(remainder) : text,
    };
  }

  const embeddedMatch = text.match(/\b(CE-LIVE-\d+|CE-\d+|CE\d+)\b/i);
  return {
    refCode: embeddedMatch ? embeddedMatch[1].toUpperCase() : null,
    body: capitalizeFirst(text),
  };
}

/**
 * Checks whether a supporting patent ref looks like a standard publication number
 * (e.g., US-20230001234-A1, WO2022123456A1, EP3912345B1) so it can open on Google Patents.
 */
function buildGooglePatentsUrl(ref: string): string | null {
  const cleaned = ref.trim().replace(/[\s-]+/g, '');
  if (/^[A-Z]{2}\d{5,}[A-Z]\d?$/i.test(cleaned)) {
    return `https://patents.google.com/patent/${encodeURIComponent(cleaned.toUpperCase())}`;
  }
  return null;
}

export function S03Insights({ onOpenSources }: S03InsightsProps) {
  const {
    state,
    dispatch,
    isLiveMode,
    setDataMode,
    clusters,
    domains,
    megatrends,
    subtrends,
    marketNeeds,
    allCommercialEvidence,
    allOpportunities,
    momentumByClusterId,
    liveEvidenceLoadingByCluster,
    liveOpportunitiesLoadingByCluster,
    liveOpportunitiesErrorByCluster,
    loadLiveOpportunities,
    decisionAssessment,
    decisionUnavailableError,
    decisionLoading,
    decisionWeightMode,
    decisionWeightsById,
    decisionExplanation,
    decisionExplanationLoading,
    runDecisionAssessment,
    updateDecisionWeightSlider,
    resetDecisionWeightsToAi,
    applyEqualDecisionWeights,
    requestDecisionExplanation,
  } = useInvestigation();

  const [expandedEvidenceByOppId, setExpandedEvidenceByOppId] = useState<
    Record<string, boolean>
  >({});
  const [expandedAppsByOppId, setExpandedAppsByOppId] = useState<
    Record<string, boolean>
  >({});
  const [expandedSectionsByKey, setExpandedSectionsByKey] = useState<
    Record<string, boolean>
  >({});
  const [isDecisionPanelOpen, setIsDecisionPanelOpen] = useState(false);

  const resolved = useMemo(
    () =>
      resolveS03ClusterContext({
        clusters,
        domains,
        megatrends,
        subtrends,
        marketNeeds,
        selectedClusterId: state.selectedClusterId,
        selectedDomainId: state.selectedDomainId,
      }),
    [
      clusters,
      domains,
      megatrends,
      subtrends,
      marketNeeds,
      state.selectedClusterId,
      state.selectedDomainId,
    ]
  );

  const effectiveCluster = resolved.cluster;
  const effectiveDomain = resolved.domain;
  const effectiveMegatrend = resolved.megatrend;
  const effectiveMarketNeed = resolved.marketNeed;
  const siblingClusters = resolved.siblingClusters;

  const isMegatrendUserSelected = Boolean(
    state.selectedMegatrendId &&
      effectiveMegatrend &&
      state.selectedMegatrendId === effectiveMegatrend.id
  );

  const effectiveMomentum = effectiveCluster
    ? momentumByClusterId[effectiveCluster.id] ?? null
    : null;

  const clusterOpportunities = useMemo(
    () => selectOpportunitiesByCluster(allOpportunities, effectiveCluster?.id ?? null),
    [allOpportunities, effectiveCluster?.id]
  );

  const summaryStrip = useMemo(
    () =>
      buildClusterPatentSummaryStrip(
        effectiveMomentum,
        state.startYear,
        state.endYear
      ),
    [effectiveMomentum, state.startYear, state.endYear]
  );

  const opportunityViewModels = useMemo(
    () =>
      clusterOpportunities.map((opp) =>
        buildOpportunityCardViewModel(
          opp,
          allCommercialEvidence,
          effectiveMomentum,
          state.startYear,
          state.endYear
        )
      ),
    [
      clusterOpportunities,
      allCommercialEvidence,
      effectiveMomentum,
      state.startYear,
      state.endYear,
    ]
  );

  useEffect(() => {
    if (!state.targetSection || state.currentScreen !== 'S03') return;
    const el = document.getElementById(state.targetSection);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [state.targetSection, state.currentScreen, effectiveCluster?.id]);

  useEffect(() => {
    setExpandedEvidenceByOppId({});
    setExpandedAppsByOppId({});
    setExpandedSectionsByKey({});
    setIsDecisionPanelOpen(false);
  }, [effectiveCluster?.id, state.dataMode]);

  if (!effectiveCluster || !effectiveDomain) {
    return <ClusterEmptyPrompt screenLabel="S03 · Opportunity Insights" />;
  }

  const isEvidencePending = Boolean(
    isLiveMode && liveEvidenceLoadingByCluster[effectiveCluster.id]
  );
  const isSynthesizing = Boolean(
    isLiveMode && liveOpportunitiesLoadingByCluster[effectiveCluster.id]
  );
  const synthesisError = isLiveMode
    ? liveOpportunitiesErrorByCluster[effectiveCluster.id] ?? null
    : null;

  function handleNavigateToS02(
    targetSection: 'patent-growth' | 'technology-landscape' | null
  ) {
    if (!effectiveCluster) return;
    if (state.selectedClusterId !== effectiveCluster.id) {
      dispatch({
        type: 'SELECT_CLUSTER',
        clusterId: effectiveCluster.id,
        discoveryMethod: 'cluster',
      });
    }
    dispatch({
      type: 'SET_SCREEN',
      screen: 'S02',
      targetSection,
    });
  }

  function handleBackToScreener() {
    dispatch({
      type: 'SET_SCREEN',
      screen: 'S01',
      targetSection: null,
    });
  }

  function toggleEvidenceDrawer(oppId: string) {
    setExpandedEvidenceByOppId((prev) => ({
      ...prev,
      [oppId]: !prev[oppId],
    }));
  }

  function toggleApplications(oppId: string) {
    setExpandedAppsByOppId((prev) => ({
      ...prev,
      [oppId]: !prev[oppId],
    }));
  }

  function toggleRightSection(key: string) {
    setExpandedSectionsByKey((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  const cagrColor = STATUS_META[summaryStrip.cagrStatus].color;
  const assessableOpportunities = opportunityViewModels.filter(
    (vm) => !vm.isInsufficientEvidence
  );
  const canOpenDecisionPanel =
    !isEvidencePending &&
    !isSynthesizing &&
    !synthesisError &&
    assessableOpportunities.length > 0;

  const clusterCommercialEvidence = allCommercialEvidence.filter(
    (e) => e.clusterId === effectiveCluster.id
  );

  const decisionAssessRequestPayload = {
    domainName: effectiveDomain.name,
    clusterId: effectiveCluster.id,
    clusterName: effectiveCluster.name,
    megatrendName: effectiveMegatrend?.name ?? 'Unavailable',
    marketNeedName: effectiveMarketNeed?.name ?? 'Unavailable',
    dataMode: (isLiveMode ? 'live' : 'synthetic') as 'live' | 'synthetic',
    patentSummary: {
      analysisPeriod: summaryStrip.analysisPeriodText,
      totalFamiliesText: summaryStrip.totalFamiliesText,
      cagrText: summaryStrip.cagrText,
      latestYoyText: summaryStrip.latestYoyText,
      completenessNote: summaryStrip.completenessNote,
      isUnavailable: summaryStrip.totalFamiliesText === 'Unavailable',
    },
    commercialEvidence: clusterCommercialEvidence.map((e) => ({
      id: e.id,
      kind: e.kind,
      statement: e.statement,
      implicationNote: e.implicationNote,
      informationGap: e.informationGap,
      direction: e.direction,
    })),
    opportunities: assessableOpportunities.map((vm) => ({
      id: vm.id,
      title: vm.researchSubjectArea,
      commercialProblem: vm.commercialProblem,
      researchDirection: vm.potentialResearchDirection,
      barriers: [vm.barriersSummary, ...vm.technicalLimitations].filter(Boolean),
      contradictoryEvidence: vm.contradictoryEvidence,
      informationGaps: vm.informationGaps,
      recommendedNextInvestigations: vm.recommendedNextInvestigations,
      linkedEvidenceIds: vm.linkedEvidenceIds,
    })),
  };

  return (
    <div className="space-y-7">
      {/* 1. Tidy Top Context Header */}
      <div className="space-y-3.5">
        {/* Row 1: Breadcrumb left; cluster dropdown + subtle Regenerate right */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-[#A1A1A6]"
          >
            <button
              type="button"
              onClick={handleBackToScreener}
              className="transition-colors hover:text-[#F5F5F7] whitespace-nowrap"
            >
              Discover
            </button>
            <span aria-hidden="true" className="text-[#48484D]">
              /
            </span>
            <button
              type="button"
              onClick={() => handleNavigateToS02('technology-landscape')}
              className="transition-colors hover:text-[#F5F5F7] whitespace-nowrap"
            >
              {effectiveDomain.name}
            </button>
            <span aria-hidden="true" className="text-[#48484D]">
              /
            </span>
            <span className="font-medium text-[#F5F5F7]">
              {effectiveCluster.name}
            </span>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {siblingClusters.length > 1 && (
              <div className="flex items-center gap-2 text-xs">
                <label
                  htmlFor="s03-cluster-switcher"
                  className="text-[#8E8E93] whitespace-nowrap"
                >
                  Cluster
                </label>
                <select
                  id="s03-cluster-switcher"
                  value={effectiveCluster.id}
                  onChange={(e) =>
                    dispatch({
                      type: 'SELECT_CLUSTER',
                      clusterId: e.target.value,
                      discoveryMethod: 'cluster',
                    })
                  }
                  className="cursor-pointer rounded-lg border border-[#303034] bg-[#171719] px-3 py-1.5 text-xs font-normal text-[#F5F5F7] transition-colors hover:border-[#48484D] focus:border-[#2997FF] focus:outline-none"
                >
                  {siblingClusters.map((c) => (
                    <option
                      key={c.id}
                      value={c.id}
                      className="bg-[#171719] text-[#F5F5F7]"
                    >
                      {c.name} ({c.id})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isLiveMode && (
              <button
                type="button"
                disabled={isSynthesizing}
                onClick={() => void loadLiveOpportunities(effectiveCluster.id, true)}
                aria-label="Regenerate research opportunity hypotheses"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#303034]/80 bg-transparent px-2.5 py-1.5 text-xs font-normal text-[#A1A1A6] transition-colors hover:border-[#48484D] hover:bg-[#171719] hover:text-[#F5F5F7] disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-[#8E8E93] ${isSynthesizing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isSynthesizing ? 'Synthesising…' : 'Regenerate'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Two quiet metadata pills for Megatrend and Market Need */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#303034] bg-[#171719] px-3 py-1 text-xs">
            <span className="text-[#8E8E93]">Megatrend</span>
            <span aria-hidden="true" className="text-[#303034]">
              ·
            </span>
            <span className="font-normal text-[#D1D1D6]">
              {effectiveMegatrend?.name ?? 'Unavailable'}
            </span>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-[#303034] bg-[#171719] px-3 py-1 text-xs">
            <span className="text-[#8E8E93]">Market need</span>
            <span aria-hidden="true" className="text-[#303034]">
              ·
            </span>
            <span className="font-normal text-[#D1D1D6]">
              {effectiveMarketNeed?.name ?? 'Unavailable'}
            </span>
          </div>

          <span className="text-[11px] text-[#8E8E93] pl-1">
            {isLiveMode
              ? 'DS01/DS02 context'
              : isMegatrendUserSelected
                ? 'Selected via megatrend browse'
                : 'Resolved from cluster context'}
          </span>
        </div>
      </div>

      {/* 2. Page Header */}
      <header className="space-y-1.5">
        <h1 className="text-[28px] font-semibold tracking-tight leading-[1.15] text-[#F5F5F7] sm:text-[32px]">
          Research opportunity insights
        </h1>
        <p className="text-[15px] font-normal leading-relaxed text-[#A1A1A6]">
          Research hypotheses, not patentability or investment conclusions.
        </p>
      </header>

      {/* 3. Sleek 4-Column KPI Summary Strip with crisp subtle vertical dividers */}
      <section
        aria-label="Cluster patent context summary"
        className="rounded-[20px] border border-[#303034] bg-[#171719] px-6 py-5"
      >
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-[#26262A]">
          <div className="lg:pr-6">
            <p className="text-xs font-normal text-[#8E8E93]">Technology cluster</p>
            <p className="mt-1.5 text-[18px] font-semibold tracking-tight leading-snug text-[#F5F5F7]">
              {effectiveCluster.name}
            </p>
            <p className="mt-1 font-mono text-[11px] font-normal text-[#8E8E93]">
              {effectiveCluster.id} · {effectiveDomain.name}
            </p>
          </div>

          <div className="lg:px-6">
            <p className="text-xs font-normal text-[#8E8E93]">Patent families</p>
            <p
              className={`mt-1.5 text-[20px] font-semibold tracking-tight tabular-nums ${
                summaryStrip.totalFamiliesText === 'Unavailable'
                  ? 'text-[#8E8E93]'
                  : 'text-[#F5F5F7]'
              }`}
            >
              {summaryStrip.totalFamiliesText}
            </p>
            <p className="mt-1 text-[11px] font-normal text-[#8E8E93]">
              Aggregate historical counts
            </p>
          </div>

          <div className="lg:px-6">
            <p className="text-xs font-normal text-[#8E8E93]">Historical CAGR</p>
            <p
              className="mt-1.5 text-[20px] font-semibold tracking-tight tabular-nums"
              style={{ color: cagrColor }}
            >
              {summaryStrip.cagrText}
            </p>
            {summaryStrip.completenessNote && (
              <p className="mt-1 text-[11px] font-normal leading-snug text-[#8E8E93]">
                {summaryStrip.completenessNote}
              </p>
            )}
          </div>

          <div className="lg:pl-6">
            <p className="text-xs font-normal text-[#8E8E93]">Analysis period</p>
            <p className="mt-1.5 text-[20px] font-semibold tracking-tight text-[#F5F5F7] tabular-nums">
              {summaryStrip.analysisPeriodText}
            </p>
            <p className="mt-1 text-[11px] font-normal text-[#8E8E93] tabular-nums">
              Latest YoY: {summaryStrip.latestYoyText}
            </p>
          </div>
        </div>
      </section>

      {/* 4. Opportunity Hypothesis Cards */}
      <section
        id="opportunity-insights"
        aria-label="Research opportunity hypotheses"
        className="scroll-mt-24 space-y-7"
      >
        {isEvidencePending || isSynthesizing ? (
          <div className="space-y-5">
            <p className="text-xs font-normal text-[#5CB2FF]">
              {isEvidencePending
                ? 'Retrieving grounded commercial evidence (DS07) — DS09 opportunity synthesis will start automatically once upstream evidence completes…'
                : 'Synthesising evidence-backed pre-disclosure research hypotheses from retrieved DS07 commercial evidence and cluster patent metrics (DS09)…'}
            </p>
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-64 animate-pulse rounded-[20px] border border-[#303034] bg-[#171719]"
              />
            ))}
          </div>
        ) : synthesisError ? (
          <div className="rounded-[20px] border border-[#303034] bg-[#171719] p-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5B567]">
              DS09 Research Synthesis Unavailable
            </p>
            <h2 className="mt-2 text-[20px] font-semibold tracking-tight text-[#F5F5F7]">
              Unable to generate live research hypotheses for {effectiveCluster.name}
            </h2>
            <p className="mt-2 max-w-2xl text-[14.5px] font-normal leading-[1.6] text-[#A1A1A6]">
              {synthesisError}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void loadLiveOpportunities(effectiveCluster.id, true)}
                className="rounded-full bg-[#2997FF] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90"
              >
                Retry DS09 synthesis
              </button>
              <button
                type="button"
                onClick={() => setDataMode('synthetic')}
                className="rounded-full border border-[#303034] bg-[#222224] px-4 py-2 text-xs font-normal text-[#F5F5F7] transition-colors hover:border-[#2997FF]"
              >
                Switch to Synthetic Demo Data
              </button>
              {onOpenSources && (
                <button
                  type="button"
                  onClick={onOpenSources}
                  className="text-xs font-normal text-[#A1A1A6] hover:text-[#F5F5F7] hover:underline"
                >
                  Inspect Source Register
                </button>
              )}
            </div>
          </div>
        ) : opportunityViewModels.length === 0 ? (
          <div className="rounded-[20px] border border-[#303034] bg-[#171719] p-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5B567]">
              Missing opportunity records · Marked for investigation
            </p>
            <h2 className="mt-2 text-[20px] font-semibold tracking-tight text-[#F5F5F7]">
              No {isLiveMode ? 'live' : 'synthetic'} opportunity hypotheses linked to{' '}
              {effectiveCluster.name}
            </h2>
            <p className="mt-2 max-w-2xl text-[14.5px] font-normal leading-[1.6] text-[#A1A1A6]">
              No opportunity records exist for cluster {effectiveCluster.id} in the
              shared dataset. This cluster requires primary research scoping before
              formulating pre-disclosure hypotheses.
            </p>
          </div>
        ) : (
          opportunityViewModels.map((vm) => {
            if (vm.isInsufficientEvidence) {
              return (
                <article
                  key={vm.id}
                  className="rounded-[20px] border border-[#303034] bg-[#171719] p-7 sm:p-8"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5B567]">
                    INSUFFICIENT EVIDENCE · DS09
                  </p>
                  <h2 className="mt-2 text-[20px] font-semibold tracking-tight leading-[1.3] text-[#F5F5F7]">
                    {vm.researchSubjectArea}
                  </h2>
                  <p className="mt-2 text-[14.5px] font-normal leading-[1.6] text-[#D1D1D6]">
                    {vm.insufficientEvidenceReason ||
                      'Available upstream evidence does not support a credible pre-disclosure research direction.'}
                  </p>
                  {vm.recommendedNextInvestigations.length > 0 && (
                    <div className="mt-5 border-t border-[#26262A] pt-4">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E8E93]">
                        Next investigations
                      </p>
                      <ul className="space-y-1.5 text-[14px] font-normal leading-[1.6] text-[#A1A1A6]">
                        {vm.recommendedNextInvestigations.map((step, i) => (
                          <li key={i} className="flex gap-2">
                            <span aria-hidden="true" className="text-[#525258]">
                              ·
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              );
            }

            const isDrawerOpen = Boolean(expandedEvidenceByOppId[vm.id]);
            const isAppsOpen = Boolean(expandedAppsByOppId[vm.id]);
            const isHighlighted = state.selectedOpportunityId === vm.id;
            const evidenceIdListText =
              vm.linkedEvidenceIds.length > 0
                ? vm.linkedEvidenceIds.join(' · ')
                : 'None linked';

            // Clean normalized eyebrow with quiet dots instead of slashes
            const cleanEyebrow = vm.eyebrow.replace(/\s*\/\s*/g, ' · ');

            // Compose right-column Barriers & Contradictions list without duplicates
            type BarrierBullet =
              | { kind: 'contradictory'; refCode: string | null; text: string }
              | { kind: 'barrier'; text: string };

            const barrierBullets: BarrierBullet[] = [];
            for (const item of vm.contradictoryEvidence) {
              const parsed = parseContradictorySignal(item);
              if (parsed.body) {
                barrierBullets.push({
                  kind: 'contradictory',
                  refCode: parsed.refCode,
                  text: parsed.body,
                });
              }
            }
            const seenBarrierTexts = new Set<string>();
            if (vm.barriersSummary.trim()) {
              seenBarrierTexts.add(vm.barriersSummary.trim().toLowerCase());
              barrierBullets.push({
                kind: 'barrier',
                text: vm.barriersSummary.trim(),
              });
            }
            for (const lim of vm.technicalLimitations) {
              const trimmed = lim.trim();
              if (trimmed && !seenBarrierTexts.has(trimmed.toLowerCase())) {
                seenBarrierTexts.add(trimmed.toLowerCase());
                barrierBullets.push({ kind: 'barrier', text: trimmed });
              }
            }

            const barriersKey = `${vm.id}:barriers`;
            const gapsKey = `${vm.id}:gaps`;
            const nextKey = `${vm.id}:next`;

            const barriersExpanded = Boolean(expandedSectionsByKey[barriersKey]);
            const gapsExpanded = Boolean(expandedSectionsByKey[gapsKey]);
            const nextExpanded = Boolean(expandedSectionsByKey[nextKey]);

            const visibleBarriers = barriersExpanded
              ? barrierBullets
              : barrierBullets.slice(0, MAX_COLLAPSED_BULLETS);
            const hiddenBarriersCount = Math.max(
              0,
              barrierBullets.length - MAX_COLLAPSED_BULLETS
            );

            const visibleGaps = gapsExpanded
              ? vm.informationGaps
              : vm.informationGaps.slice(0, MAX_COLLAPSED_BULLETS);
            const hiddenGapsCount = Math.max(
              0,
              vm.informationGaps.length - MAX_COLLAPSED_BULLETS
            );

            const visibleNext = nextExpanded
              ? vm.recommendedNextInvestigations
              : vm.recommendedNextInvestigations.slice(0, MAX_COLLAPSED_BULLETS);
            const hiddenNextCount = Math.max(
              0,
              vm.recommendedNextInvestigations.length - MAX_COLLAPSED_BULLETS
            );

            return (
              <article
                key={vm.id}
                aria-label={`${vm.id}: ${vm.researchSubjectArea}`}
                className={`rounded-[20px] border bg-[#171719] p-6 transition-colors sm:p-8 ${
                  isHighlighted ? 'border-[#2997FF]/55' : 'border-[#303034]'
                }`}
              >
                {/* Balanced Two-Column Grid (52% left / 48% right) with align-items: start */}
                <div className="grid items-start gap-7 lg:grid-cols-[52%_48%] lg:gap-0">
                  {/* Left Column (52%) */}
                  <div className="space-y-5 lg:pr-8">
                    {/* Eyebrow + Title */}
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E8E93]">
                        {cleanEyebrow}
                      </p>
                      <h2 className="text-[20px] font-semibold tracking-tight leading-[1.3] text-[#F5F5F7] sm:text-[21px]">
                        {vm.researchSubjectArea}
                      </h2>
                    </div>

                    {/* Commercial Problem */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E8E93]">
                        Commercial problem
                      </p>
                      <p
                        className={`text-[14.5px] font-normal leading-[1.6] ${
                          vm.isCommercialProblemMissing
                            ? 'text-[#A1A1A6]'
                            : 'text-[#D1D1D6]'
                        }`}
                      >
                        {vm.commercialProblem}
                      </p>
                    </div>

                    {/* Research Direction */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E8E93]">
                        Research direction
                      </p>
                      <p
                        className={`text-[14.5px] font-normal leading-[1.6] ${
                          vm.isResearchDirectionMissing
                            ? 'text-[#A1A1A6]'
                            : 'text-[#D1D1D6]'
                        }`}
                      >
                        {vm.potentialResearchDirection}
                      </p>
                    </div>

                    {/* Compact 1-Row Patent Context Box (#1D1D20 subtle surface with clickable patent pills) */}
                    <div className="rounded-[12px] border border-[#26262A] bg-[#1D1D20] px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-normal leading-relaxed text-[#A1A1A6] tabular-nums">
                          <span className="text-[#8E8E93]">Patent context: </span>
                          <span className="text-[#D1D1D6]">
                            {vm.patentContextSummary}
                          </span>
                        </p>

                        {vm.supportingPatentRefs.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {vm.supportingPatentRefs.map((ref) => {
                              const patentUrl = buildGooglePatentsUrl(ref);
                              if (patentUrl) {
                                return (
                                  <a
                                    key={ref}
                                    href={patentUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-full border border-[#303034] bg-[#26262A] px-2.5 py-0.5 font-mono text-[11px] font-normal text-[#5CB2FF] transition-colors hover:border-[#2997FF] hover:text-[#84C5FF]"
                                  >
                                    <span>{ref}</span>
                                    <ExternalLink
                                      className="h-2.5 w-2.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                  </a>
                                );
                              }
                              return (
                                <button
                                  key={ref}
                                  type="button"
                                  onClick={() => handleNavigateToS02('patent-growth')}
                                  className="inline-flex items-center gap-1 rounded-full border border-[#303034] bg-[#26262A] px-2.5 py-0.5 font-mono text-[11px] font-normal text-[#5CB2FF] transition-colors hover:border-[#2997FF] hover:text-[#84C5FF]"
                                >
                                  <span>{ref}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] font-normal text-[#8E8E93]">
                        {vm.patentContextCaveat}
                      </p>
                    </div>

                    {/* Inline Collapsible Commercial Applications & Scope */}
                    {vm.potentialCommercialApplications.length > 0 && (
                      <div className="pt-0.5">
                        <button
                          type="button"
                          aria-expanded={isAppsOpen}
                          onClick={() => toggleApplications(vm.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1A6] transition-colors hover:text-[#F5F5F7]"
                        >
                          <span>
                            Commercial applications &amp; scope (
                            {vm.potentialCommercialApplications.length})
                          </span>
                          {isAppsOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>

                        {isAppsOpen && (
                          <ul className="mt-2.5 space-y-1.5 text-[14px] font-normal leading-[1.6] text-[#A1A1A6]">
                            {vm.potentialCommercialApplications.map((app, idx) => (
                              <li key={idx} className="flex gap-2">
                                <span aria-hidden="true" className="text-[#525258]">
                                  ·
                                </span>
                                <span>{capitalizeFirst(app.replace(/\.+$/, ''))}.</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right Column (48%) separated by subtle 1px vertical divider (#26262A) */}
                  <div className="divide-y divide-[#26262A] border-t border-[#26262A] pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                    {/* Block 1: Barriers & Contradictions */}
                    <div className="pb-5">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E8E93]">
                        Barriers &amp; contradictions
                      </p>

                      <ul className="space-y-2.5">
                        {visibleBarriers.map((item, idx) =>
                          item.kind === 'contradictory' ? (
                            <li
                              key={`c-${idx}`}
                              className="text-[14px] font-normal leading-[1.6] text-[#D1D1D6]"
                            >
                              <span
                                className="mr-2 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium text-[#FF6961] align-baseline whitespace-nowrap"
                                style={{ backgroundColor: 'rgba(255, 105, 97, 0.10)' }}
                              >
                                <span
                                  className="h-1.5 w-1.5 rounded-full bg-[#FF6961]"
                                  aria-hidden="true"
                                />
                                <span>
                                  {item.refCode
                                    ? `Contradictory · ${item.refCode}`
                                    : 'Contradictory'}
                                </span>
                              </span>
                              <span>{item.text}</span>
                            </li>
                          ) : (
                            <li
                              key={`b-${idx}`}
                              className={`flex gap-2 text-[14px] font-normal leading-[1.6] ${
                                vm.isBarriersMissing
                                  ? 'text-[#A1A1A6]'
                                  : 'text-[#D1D1D6]'
                              }`}
                            >
                              <span aria-hidden="true" className="text-[#525258]">
                                ·
                              </span>
                              <span>{item.text}</span>
                            </li>
                          )
                        )}
                      </ul>

                      {hiddenBarriersCount > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleRightSection(barriersKey)}
                          className="mt-2 text-xs font-medium text-[#2997FF] transition-opacity hover:opacity-85 hover:underline"
                        >
                          {barriersExpanded
                            ? 'Show less'
                            : `+ ${hiddenBarriersCount} more`}
                        </button>
                      )}
                    </div>

                    {/* Block 2: Information Gaps (Amber strictly on micro-label) */}
                    <div className="py-5">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5B567]">
                        Information gaps
                      </p>

                      <ul className="space-y-2">
                        {visibleGaps.map((gap, idx) => (
                          <li
                            key={idx}
                            className={`flex gap-2 text-[14px] font-normal leading-[1.6] ${
                              vm.isInformationGapMissing
                                ? 'text-[#A1A1A6]'
                                : 'text-[#D1D1D6]'
                            }`}
                          >
                            <span aria-hidden="true" className="text-[#525258]">
                              ·
                            </span>
                            <span>{gap}</span>
                          </li>
                        ))}
                      </ul>

                      {hiddenGapsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleRightSection(gapsKey)}
                          className="mt-2 text-xs font-medium text-[#2997FF] transition-opacity hover:opacity-85 hover:underline"
                        >
                          {gapsExpanded ? 'Show less' : `+ ${hiddenGapsCount} more`}
                        </button>
                      )}
                    </div>

                    {/* Block 3: Next Investigations */}
                    <div className="pt-5">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E8E93]">
                        Next investigations
                      </p>

                      <ul className="space-y-2">
                        {visibleNext.map((step, idx) => (
                          <li
                            key={idx}
                            className="flex gap-2 text-[14px] font-normal leading-[1.6] text-[#A1A1A6]"
                          >
                            <span aria-hidden="true" className="text-[#525258]">
                              ·
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>

                      {hiddenNextCount > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleRightSection(nextKey)}
                          className="mt-2 text-xs font-medium text-[#2997FF] transition-opacity hover:opacity-85 hover:underline"
                        >
                          {nextExpanded ? 'Show less' : `+ ${hiddenNextCount} more`}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Clean Horizontal Footer Bar inside Card */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#26262A] pt-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      aria-expanded={isDrawerOpen}
                      aria-controls={`evidence-drawer-${vm.id}`}
                      onClick={() => toggleEvidenceDrawer(vm.id)}
                      className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#2997FF] transition-opacity hover:opacity-85 hover:underline"
                    >
                      <span>Evidence: {evidenceIdListText}</span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="ml-0.5 text-[11px] font-normal text-[#8E8E93]">
                        {isDrawerOpen ? 'Hide' : 'Inspect'}
                      </span>
                    </button>

                    <span aria-hidden="true" className="text-[#303034]">
                      ·
                    </span>

                    <button
                      type="button"
                      onClick={() => handleNavigateToS02('patent-growth')}
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#2997FF] transition-opacity hover:opacity-85 hover:underline"
                    >
                      <span>Patent context</span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <p className="text-[11px] font-normal text-[#8E8E93]">
                    {vm.isSyntheticHypothesis
                      ? 'Not AI-validated'
                      : 'Hypothesis only · Not a patentability or white-space conclusion'}
                  </p>
                </div>

                {/* Expandable Resolved Shared Commercial Evidence Records Drawer */}
                {isDrawerOpen && (
                  <div
                    id={`evidence-drawer-${vm.id}`}
                    role="region"
                    aria-label={`Resolved commercial evidence records for ${vm.id}`}
                    className="mt-4 border-t border-[#26262A] pt-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E8E93]">
                        Resolved Shared Commercial Evidence Records (
                        {vm.linkedEvidence.length})
                      </p>
                      <p className="font-mono text-[11px] font-normal text-[#8E8E93]">
                        {vm.isSyntheticHypothesis
                          ? 'Synthetic Demo Data'
                          : 'Live Intelligence'}{' '}
                        · {vm.sourceId} · {vm.coverage}
                      </p>
                    </div>

                    {vm.linkedEvidence.length === 0 ? (
                      <p className="mt-3 rounded-[12px] border border-[#2C2C30] bg-[#1E1E21] px-4 py-3 text-xs font-normal text-[#A1A1A6]">
                        No shared commercial evidence records are linked to{' '}
                        {vm.id} — marked for investigation.
                      </p>
                    ) : (
                      <div className="mt-3.5 grid gap-3.5 md:grid-cols-2">
                        {vm.linkedEvidence.map((record) => {
                          const meta = EVIDENCE_KIND_META[record.kind];
                          const hasUrl =
                            record.sourceMode !== 'synthetic' &&
                            isSafeExternalUrl(record.sourceUrl);
                          return (
                            <div
                              key={record.id}
                              className="rounded-[14px] border border-[#2C2C30] bg-[#1E1E21] p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium"
                                  style={{
                                    color: meta.textColor,
                                    backgroundColor: meta.bgColor,
                                  }}
                                >
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ backgroundColor: meta.dotColor }}
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {meta.label} ·{' '}
                                    <span className="font-mono">{record.id}</span>
                                  </span>
                                </span>
                                <span className="font-mono text-[11px] font-normal text-[#8E8E93]">
                                  {record.sourceId} · {record.sourceMode}
                                </span>
                              </div>

                              <p className="mt-2.5 text-[14px] font-normal leading-[1.55] text-[#D1D1D6]">
                                {capitalizeFirst(record.statement)}
                              </p>

                              {record.implicationNote && (
                                <p className="mt-1.5 text-xs font-normal leading-[1.55] text-[#A1A1A6]">
                                  {record.implicationNote}
                                </p>
                              )}

                              {hasUrl && (
                                <a
                                  href={record.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#2997FF] hover:underline"
                                >
                                  <span>
                                    {record.sourceOrganization ||
                                      record.sourceTitle ||
                                      'View source'}
                                  </span>
                                  <ExternalLink
                                    className="h-3 w-3 shrink-0"
                                    aria-hidden="true"
                                  />
                                </a>
                              )}

                              <p className="mt-2.5 text-xs font-normal leading-[1.5] text-[#A1A1A6]">
                                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5B567]">
                                  Information gap:{' '}
                                </span>
                                {record.informationGap ||
                                  'Not specified — marked for investigation.'}
                              </p>

                              <p className="mt-2 text-[11px] font-normal text-[#8E8E93]">
                                {record.coverage} · Retrieved {record.retrievalDate} ·{' '}
                                {record.sourceMode === 'synthetic'
                                  ? 'Local synthetic record'
                                  : 'Grounded web source'}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {(vm.missingEvidenceIds.length > 0 ||
                      vm.rejectedEvidenceIds.length > 0) && (
                      <p className="mt-3 text-xs font-normal text-[#A1A1A6]">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#E5B567]">
                          Unresolved references:{' '}
                        </span>
                        {[...vm.missingEvidenceIds, ...vm.rejectedEvidenceIds].join(
                          ', '
                        )}
                        .
                      </p>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      {/* 5. Bottom Navigation Row + P06-Gated Decision Weighting Entry Point */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <div className="flex flex-wrap items-center gap-6">
          <button
            type="button"
            onClick={() => handleNavigateToS02(null)}
            className="inline-flex items-center gap-1 text-sm font-medium text-[#2997FF] transition-opacity hover:opacity-85 hover:underline"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to technology analysis</span>
          </button>

          <button
            type="button"
            onClick={handleBackToScreener}
            className="inline-flex items-center gap-1 text-sm font-normal text-[#A1A1A6] transition-colors hover:text-[#2997FF]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to screener</span>
          </button>
        </div>

        {/* P06 Optional Experimental F07 — Expandable Decision Weighting Challenge inside S03 */}
        {canOpenDecisionPanel && (
          <button
            type="button"
            aria-expanded={isDecisionPanelOpen}
            aria-controls="experimental-decision-weighting"
            onClick={() => setIsDecisionPanelOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 text-sm font-medium text-[#2997FF] transition-opacity hover:opacity-85 hover:underline"
          >
            <span>Optional: Decision weighting challenge</span>
            {isDecisionPanelOpen ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {canOpenDecisionPanel && isDecisionPanelOpen && (
        <DecisionWeightingPanel
          clusterId={effectiveCluster.id}
          clusterName={effectiveCluster.name}
          domainName={effectiveDomain.name}
          dataMode={isLiveMode ? 'live' : 'synthetic'}
          assessRequestPayload={decisionAssessRequestPayload}
          assessment={decisionAssessment}
          unavailableError={decisionUnavailableError}
          isLoading={decisionLoading}
          weightMode={decisionWeightMode}
          weightsById={decisionWeightsById}
          explanation={decisionExplanation}
          isExplanationLoading={decisionExplanationLoading}
          onRunAssessment={runDecisionAssessment}
          onUpdateSlider={updateDecisionWeightSlider}
          onResetWeightsToAi={resetDecisionWeightsToAi}
          onApplyEqualWeights={applyEqualDecisionWeights}
          onRequestExplanation={requestDecisionExplanation}
          onCollapse={() => setIsDecisionPanelOpen(false)}
        />
      )}
    </div>
  );
}
