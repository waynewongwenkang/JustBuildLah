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
  { label: string; color: string }
> = {
  Need: { label: 'Market need', color: '#74D99F' },
  Demand: { label: 'Demand signal', color: '#74D99F' },
  Barrier: { label: 'Barrier', color: '#E5B567' },
};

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
  } = useInvestigation();

  const [expandedEvidenceByOppId, setExpandedEvidenceByOppId] = useState<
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
  }, [effectiveCluster?.id]);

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

  const cagrColor = STATUS_META[summaryStrip.cagrStatus].color;
  const isP06Enabled = state.optionalDecisionModelState.isEnabled;

  return (
    <div className="space-y-6">
      {/* 1. Breadcrumb & Megatrend/Market Need Context Row */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-[#A1A1A6]"
          >
            <button
              type="button"
              onClick={handleBackToScreener}
              className="transition-colors hover:text-[#F5F5F7]"
            >
              Discover
            </button>
            <span aria-hidden="true" className="text-[#303034]">
              /
            </span>
            <button
              type="button"
              onClick={() => handleNavigateToS02('technology-landscape')}
              className="transition-colors hover:text-[#F5F5F7]"
            >
              {effectiveDomain.name}
            </button>
            <span aria-hidden="true" className="text-[#303034]">
              /
            </span>
            <span className="font-medium text-[#F5F5F7]">
              {effectiveCluster.name}
            </span>
          </nav>

          <div className="flex items-center gap-3">
            {isLiveMode && (
              <button
                type="button"
                disabled={isSynthesizing}
                onClick={() => void loadLiveOpportunities(effectiveCluster.id, true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#303034] bg-[#171719] px-3 py-1 text-xs font-medium text-[#2997FF] transition-colors hover:border-[#2997FF] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isSynthesizing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isSynthesizing ? 'Synthesising…' : 'Regenerate DS09'}</span>
              </button>
            )}

            {siblingClusters.length > 1 && (
              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="s03-cluster-switcher" className="text-[#8E8E93]">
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
                  className="cursor-pointer rounded-full border border-[#303034] bg-[#171719] px-3 py-1 text-xs font-medium text-[#F5F5F7] transition-colors hover:border-[#2997FF] focus:border-[#2997FF] focus:outline-none"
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
          </div>
        </div>

        {/* Associated Megatrend & Market Need Context Line */}
        <p className="text-xs text-[#A1A1A6]">
          <span className="text-[#8E8E93]">Megatrend:</span>{' '}
          <span className="text-[#F5F5F7]">
            {effectiveMegatrend?.name ?? 'Unavailable — marked for investigation'}
          </span>
          <span aria-hidden="true" className="mx-2 text-[#303034]">
            ·
          </span>
          <span className="text-[#8E8E93]">Market need:</span>{' '}
          <span className="text-[#F5F5F7]">
            {effectiveMarketNeed?.name ??
              'Unavailable — marked for investigation'}
          </span>
          <span className="ml-2 text-[#8E8E93]">
            (
            {isLiveMode
              ? 'DS01/DS02 context'
              : isMegatrendUserSelected
                ? 'Selected via megatrend browse'
                : 'Resolved from cluster context'}
            )
          </span>
        </p>
      </div>

      {/* 2. Page Header */}
      <header className="space-y-1.5">
        <h1 className="text-[28px] font-semibold tracking-tight leading-[1.15] text-[#F5F5F7] sm:text-[32px]">
          Research opportunity insights
        </h1>
        <p className="text-[15px] text-[#A1A1A6] sm:text-base">
          Research hypotheses, not patentability or investment conclusions.
        </p>
      </header>

      {/* 3. Summary KPI Strip Card */}
      <section
        aria-label="Cluster patent context summary"
        className="rounded-[20px] border border-[#303034] bg-[#171719] px-6 py-5"
      >
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs text-[#A1A1A6]">Technology cluster</p>
            <p className="mt-1 text-lg font-semibold tracking-tight text-[#F5F5F7]">
              {effectiveCluster.name}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[#8E8E93]">
              {effectiveCluster.id} · {effectiveDomain.name}
            </p>
          </div>

          <div>
            <p className="text-xs text-[#A1A1A6]">Patent families</p>
            <p
              className={`mt-1 text-lg font-semibold tracking-tight tabular-nums ${
                summaryStrip.totalFamiliesText === 'Unavailable'
                  ? 'text-[#8E8E93]'
                  : 'text-[#F5F5F7]'
              }`}
            >
              {summaryStrip.totalFamiliesText}
            </p>
            <p className="mt-0.5 text-[11px] text-[#8E8E93]">
              Aggregate historical counts
            </p>
          </div>

          <div>
            <p className="text-xs text-[#A1A1A6]">Historical CAGR</p>
            <p
              className="mt-1 text-lg font-semibold tracking-tight tabular-nums"
              style={{ color: cagrColor }}
            >
              {summaryStrip.cagrText}
            </p>
            {summaryStrip.completenessNote && (
              <p className="mt-0.5 text-[11px] text-[#8E8E93]">
                {summaryStrip.completenessNote}
              </p>
            )}
          </div>

          <div>
            <p className="text-xs text-[#A1A1A6]">Analysis period</p>
            <p className="mt-1 text-lg font-semibold tracking-tight text-[#F5F5F7] tabular-nums">
              {summaryStrip.analysisPeriodText}
            </p>
            <p className="mt-0.5 text-[11px] text-[#8E8E93]">
              Latest YoY: {summaryStrip.latestYoyText}
            </p>
          </div>
        </div>
      </section>

      {/* 4. Opportunity Hypothesis Cards */}
      <section
        id="opportunity-insights"
        aria-label="Research opportunity hypotheses"
        className="scroll-mt-24 space-y-5"
      >
        {isEvidencePending || isSynthesizing ? (
          <div className="space-y-4">
            <p className="text-xs text-[#5CB2FF]">
              {isEvidencePending
                ? 'Retrieving grounded commercial evidence (DS07) — DS09 opportunity synthesis will start automatically once upstream evidence completes…'
                : 'Synthesising evidence-backed pre-disclosure research hypotheses from retrieved DS07 commercial evidence and cluster patent metrics (DS09)…'}
            </p>
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-56 animate-pulse rounded-[20px] border border-[#303034] bg-[#171719]"
              />
            ))}
          </div>
        ) : synthesisError ? (
          <div className="rounded-[20px] border border-[#303034] bg-[#171719] p-8">
            <p className="text-xs font-medium uppercase tracking-wider text-[#E5B567]">
              DS09 Research Synthesis Unavailable
            </p>
            <h2 className="mt-2 text-xl font-semibold text-[#F5F5F7]">
              Unable to generate live research hypotheses for {effectiveCluster.name}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#A1A1A6]">
              {synthesisError}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void loadLiveOpportunities(effectiveCluster.id, true)}
                className="rounded-full bg-[#2997FF] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                Retry DS09 synthesis
              </button>
              <button
                type="button"
                onClick={() => setDataMode('synthetic')}
                className="rounded-full border border-[#303034] bg-[#222224] px-4 py-2 text-xs font-medium text-[#F5F5F7] hover:border-[#2997FF]"
              >
                Switch to Synthetic Demo Data
              </button>
              {onOpenSources && (
                <button
                  type="button"
                  onClick={onOpenSources}
                  className="text-xs text-[#A1A1A6] hover:text-[#F5F5F7] hover:underline"
                >
                  Inspect Source Register
                </button>
              )}
            </div>
          </div>
        ) : opportunityViewModels.length === 0 ? (
          <div className="rounded-[20px] border border-[#303034] bg-[#171719] p-8">
            <p className="text-xs font-medium uppercase tracking-wider text-[#E5B567]">
              Missing opportunity records · Marked for investigation
            </p>
            <h2 className="mt-2 text-xl font-semibold text-[#F5F5F7]">
              No {isLiveMode ? 'live' : 'synthetic'} opportunity hypotheses linked to{' '}
              {effectiveCluster.name}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#A1A1A6]">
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
                  <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#E5B567]">
                    INSUFFICIENT EVIDENCE · DS09
                  </p>
                  <h2 className="mt-2 text-xl font-semibold text-[#F5F5F7]">
                    {vm.researchSubjectArea}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#A1A1A6]">
                    {vm.insufficientEvidenceReason ||
                      'Available upstream evidence does not support a credible pre-disclosure research direction.'}
                  </p>
                  <ul className="mt-4 space-y-1.5 text-xs text-[#A1A1A6]">
                    {vm.recommendedNextInvestigations.map((step, i) => (
                      <li key={i}>· {step}</li>
                    ))}
                  </ul>
                </article>
              );
            }

            const isDrawerOpen = Boolean(expandedEvidenceByOppId[vm.id]);
            const isHighlighted = state.selectedOpportunityId === vm.id;
            const evidenceIdListText =
              vm.linkedEvidenceIds.length > 0
                ? vm.linkedEvidenceIds.join(' · ')
                : 'None linked (marked for investigation)';

            return (
              <article
                key={vm.id}
                aria-label={`${vm.id}: ${vm.researchSubjectArea}`}
                className={`rounded-[20px] border bg-[#171719] p-7 transition-colors sm:p-8 ${
                  isHighlighted ? 'border-[#2997FF]/55' : 'border-[#303034]'
                }`}
              >
                <div className="grid gap-7 lg:grid-cols-12 lg:gap-8">
                  {/* Left Column (~58%) */}
                  <div className="flex flex-col justify-between space-y-5 lg:col-span-7">
                    <div className="space-y-3">
                      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#A1A1A6]">
                        {vm.eyebrow}{' '}
                        <span className="text-[#8E8E93]">
                          {vm.isSyntheticHypothesis
                            ? '· Not AI-validated'
                            : '· Not a patentability or white-space conclusion'}
                        </span>
                      </p>

                      <h2 className="text-[20px] font-semibold tracking-tight leading-snug text-[#F5F5F7] sm:text-[22px]">
                        {vm.researchSubjectArea}
                      </h2>

                      <div className="space-y-2.5 pt-0.5">
                        <p
                          className={`text-[15px] leading-relaxed ${
                            vm.isCommercialProblemMissing
                              ? 'text-[#E5B567]'
                              : 'text-[#F5F5F7]/90'
                          }`}
                        >
                          <span className="text-[#A1A1A6]">
                            Commercial problem:{' '}
                          </span>
                          {vm.commercialProblem}
                        </p>

                        {vm.potentialCommercialApplications.length > 0 && (
                          <p className="text-sm leading-relaxed text-[#A1A1A6]">
                            <span className="font-medium text-[#F5F5F7]/85">
                              Potential commercial applications:{' '}
                            </span>
                            {vm.potentialCommercialApplications
                              .map((app) => app.replace(/\.+$/, ''))
                              .join('; ')}
                            .
                          </p>
                        )}

                        <p
                          className={`text-sm leading-relaxed ${
                            vm.isResearchDirectionMissing
                              ? 'text-[#E5B567]'
                              : 'text-[#A1A1A6]'
                          }`}
                        >
                          <span className="font-medium text-[#F5F5F7]/85">
                            Potential research direction (hypothetical):{' '}
                          </span>
                          {vm.potentialResearchDirection}
                        </p>
                      </div>

                      {/* Quiet Inline Cluster Patent Context Line */}
                      <div className="rounded-[12px] border border-[#303034]/70 bg-[#09090B]/45 px-3.5 py-2.5 text-xs leading-relaxed">
                        <p
                          className={
                            vm.isPatentContextUnavailable
                              ? 'text-[#E5B567]'
                              : 'text-[#A1A1A6] tabular-nums'
                          }
                        >
                          <span className="font-medium text-[#F5F5F7]/85">
                            Cluster patent context:{' '}
                          </span>
                          {vm.patentContextSummary}
                        </p>
                        {vm.supportingPatentRefs.length > 0 && (
                          <p className="mt-1 font-mono text-[11px] text-[#5CB2FF]">
                            Referenced patent context: {vm.supportingPatentRefs.join(' · ')}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-[#8E8E93]">
                          {vm.patentContextCaveat}
                        </p>
                      </div>
                    </div>

                    {/* Two Clean Stacked #2997FF Links */}
                    <div className="flex flex-col items-start gap-2 pt-1">
                      <button
                        type="button"
                        aria-expanded={isDrawerOpen}
                        aria-controls={`evidence-drawer-${vm.id}`}
                        onClick={() => toggleEvidenceDrawer(vm.id)}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2997FF] transition-opacity hover:opacity-85 hover:underline"
                      >
                        <span>Evidence: {evidenceIdListText}</span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="ml-1 text-[11px] font-normal text-[#8E8E93]">
                          {isDrawerOpen ? '(Hide records)' : '(Inspect records)'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleNavigateToS02('patent-growth')}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2997FF] transition-opacity hover:opacity-85 hover:underline"
                      >
                        <span>Patent context</span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>

                  {/* Right Column (~42%) */}
                  <div className="space-y-5 border-t border-[#303034] pt-6 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A1A1A6]">
                        Barriers & Contradictory Signals
                      </p>
                      <p
                        className={`mt-1.5 text-sm leading-relaxed ${
                          vm.isBarriersMissing
                            ? 'text-[#E5B567]'
                            : 'text-[#F5F5F7]'
                        }`}
                      >
                        {vm.barriersSummary}
                      </p>
                      {vm.contradictoryEvidence.length > 0 && (
                        <ul className="mt-2 space-y-1 text-xs leading-relaxed text-[#FF6961]/90">
                          {vm.contradictoryEvidence.map((item, idx) => (
                            <li key={idx} className="flex gap-2">
                              <span aria-hidden="true">·</span>
                              <span>Contradictory: {item}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {vm.technicalLimitations.filter(
                        (lim) => lim.trim() !== vm.barriersSummary.trim()
                      ).length > 0 && (
                        <ul className="mt-2 space-y-1 text-xs leading-relaxed text-[#A1A1A6]">
                          {vm.technicalLimitations
                            .filter((lim) => lim.trim() !== vm.barriersSummary.trim())
                            .map((lim, idx) => (
                              <li key={idx} className="flex gap-2">
                                <span
                                  aria-hidden="true"
                                  className="text-[#8E8E93]"
                                >
                                  ·
                                </span>
                                <span>{lim}</span>
                              </li>
                            ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5B567]">
                        Information gap
                      </p>
                      <ul className="mt-1.5 space-y-1.5 text-sm leading-relaxed text-[#F5F5F7]">
                        {vm.informationGaps.map((gap, idx) => (
                          <li
                            key={idx}
                            className={
                              vm.isInformationGapMissing
                                ? 'text-[#E5B567]'
                                : 'text-[#F5F5F7]'
                            }
                          >
                            {gap}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A1A1A6]">
                        Next investigation
                      </p>
                      <ul className="mt-1.5 space-y-1.5 text-sm leading-relaxed text-[#A1A1A6]">
                        {vm.recommendedNextInvestigations.map((step, idx) => (
                          <li
                            key={idx}
                            className={
                              vm.isNextInvestigationMissing
                                ? 'text-[#E5B567]'
                                : 'text-[#A1A1A6]'
                            }
                          >
                            {step}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Inline Shared Commercial Evidence Drawer */}
                {isDrawerOpen && (
                  <div
                    id={`evidence-drawer-${vm.id}`}
                    role="region"
                    aria-label={`Resolved commercial evidence records for ${vm.id}`}
                    className="mt-6 border-t border-[#303034] pt-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-[#A1A1A6]">
                        Resolved Shared Commercial Evidence Records (
                        {vm.linkedEvidence.length})
                      </p>
                      <p className="font-mono text-[11px] text-[#8E8E93]">
                        {vm.isSyntheticHypothesis ? 'Synthetic Demo Data' : 'Live Intelligence'} ·{' '}
                        {vm.sourceId} · {vm.coverage}
                      </p>
                    </div>

                    {vm.linkedEvidence.length === 0 ? (
                      <p className="mt-3 rounded-[12px] bg-[#222224] px-4 py-3 text-xs text-[#E5B567]">
                        No shared commercial evidence records are linked to{' '}
                        {vm.id} — marked for investigation.
                      </p>
                    ) : (
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        {vm.linkedEvidence.map((record) => {
                          const meta = EVIDENCE_KIND_META[record.kind];
                          const hasUrl =
                            record.sourceMode !== 'synthetic' &&
                            isSafeExternalUrl(record.sourceUrl);
                          return (
                            <div
                              key={record.id}
                              className="rounded-[14px] border border-[#303034]/80 bg-[#222224] p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p
                                  className="text-xs font-medium"
                                  style={{ color: meta.color }}
                                >
                                  {meta.label} ({record.kind}) ·{' '}
                                  <span className="font-mono">{record.id}</span>
                                </p>
                                <span className="font-mono text-[11px] text-[#8E8E93]">
                                  {record.sourceId} · {record.sourceMode}
                                </span>
                              </div>

                              <p className="mt-1.5 text-sm font-medium text-[#F5F5F7]">
                                {capitalizeFirst(record.statement)}
                              </p>

                              {record.implicationNote && (
                                <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1A6]">
                                  {record.implicationNote}
                                </p>
                              )}

                              {hasUrl && (
                                <a
                                  href={record.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#2997FF] hover:underline"
                                >
                                  <span>
                                    {record.sourceOrganization || record.sourceTitle || 'View source'}
                                  </span>
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </a>
                              )}

                              <p className="mt-2 text-[11px] leading-relaxed text-[#E5B567]/90">
                                <span className="font-medium">
                                  Record gap:{' '}
                                </span>
                                {record.informationGap ||
                                  'Not specified — marked for investigation.'}
                              </p>

                              <p className="mt-2 text-[11px] text-[#8E8E93]">
                                Provenance: {record.coverage} · Retrieved{' '}
                                {record.retrievalDate} ·{' '}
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
                      <p className="mt-3 text-xs text-[#E5B567]">
                        Unresolved or rejected evidence references (not found in retrieved data):{' '}
                        {[...vm.missingEvidenceIds, ...vm.rejectedEvidenceIds].join(', ')}.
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
            className="inline-flex items-center gap-1 text-sm font-medium text-[#A1A1A6] transition-colors hover:text-[#2997FF]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to screener</span>
          </button>
        </div>

        {/* P06 strictly reserved — inactive in P05 */}
        {isP06Enabled && (
          <button
            type="button"
            aria-expanded={isDecisionPanelOpen}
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

      {isP06Enabled && isDecisionPanelOpen && (
        <section
          aria-label="Decision criteria weighting panel"
          className="rounded-[20px] border border-[#303034] bg-[#171719] p-6 sm:p-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303034] pb-4">
            <div>
              <p className="text-xs text-[#8E8E93]">
                {state.optionalDecisionModelState.modelIdentifier}
              </p>
              <h2 className="mt-1 text-lg font-semibold text-[#F5F5F7]">
                Decision Criteria Weighting
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setIsDecisionPanelOpen(false)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1A6] hover:text-[#F5F5F7]"
            >
              <span>Collapse</span>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-4 text-sm text-[#A1A1A6]">
            {state.optionalDecisionModelState.lastComparisonNote}
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {state.optionalDecisionModelState.criteria.map((c) => (
              <div key={c.id} className="rounded-[14px] bg-[#222224] p-4">
                <p className="text-xs text-[#A1A1A6]">{c.label}</p>
                <p className="mt-1 text-lg font-semibold text-[#F5F5F7] tabular-nums">
                  {(c.importanceWeight * 100).toFixed(0)}% weight
                </p>
                <p className="mt-1 text-xs text-[#8E8E93]">{c.rationale}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
