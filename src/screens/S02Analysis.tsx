import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { ClusterEmptyPrompt } from '../components/ClusterEmptyPrompt';
import { DomainTreemap } from '../components/DomainTreemap';
import { EvidenceRecordModal } from '../components/EvidenceRecordModal';
import { PatentTrajectoryChart } from '../components/PatentTrajectoryChart';
import { STATUS_META } from '../components/StatusIndicator';
import { useInvestigation } from '../state/InvestigationContext';
import { resolveSectionDomId } from '../state/investigationState';
import type { CommercialEvidence, CommercialEvidenceKind } from '../types/foresight';

interface S02AnalysisProps {
  onOpenSources?: () => void;
}

const EVIDENCE_GROUP_ORDER: Array<{
  kind: CommercialEvidenceKind;
  heading: string;
  color: string;
}> = [
  { kind: 'Need', heading: 'Market need', color: '#74D99F' },
  { kind: 'Demand', heading: 'Demand signal', color: '#74D99F' },
  { kind: 'Barrier', heading: 'Barrier', color: '#E5B567' },
];

export function S02Analysis({ onOpenSources }: S02AnalysisProps) {
  const {
    state,
    dispatch,
    isLiveMode,
    setDataMode,
    clusters,
    patentDatasets,
    activeCluster,
    activeDomain,
    activeMegatrend,
    isMegatrendUserSelected,
    activeSubtrend,
    activeMarketNeed,
    activeMomentum,
    activeCommercialEvidence,
    activeOpportunities,
    momentumByClusterId,
    liveEvidenceLoadingByCluster,
    liveEvidenceErrorByCluster,
    liveAttributionByCluster,
    loadLiveCommercialEvidence,
    wipoImported,
  } = useInvestigation();

  const [selectedEvidenceRecord, setSelectedEvidenceRecord] =
    useState<CommercialEvidence | null>(null);

  const resolvedTargetDomId = resolveSectionDomId(state.targetSection);

  useEffect(() => {
    if (!resolvedTargetDomId || state.currentScreen !== 'S02') return;
    const el = document.getElementById(resolvedTargetDomId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (typeof el.focus === 'function') {
        el.focus({ preventScroll: true });
      }
    }
  }, [resolvedTargetDomId, state.currentScreen, state.selectedClusterId]);

  if (!activeCluster || !activeDomain) {
    return <ClusterEmptyPrompt screenLabel="S02 · Technology Analysis" />;
  }

  const dataset = patentDatasets[activeCluster.id] ?? null;
  const domainClusters = clusters.filter((c) => c.domainId === activeDomain.id);
  const yearsOptions = Array.from({ length: 15 }, (_, i) => 2011 + i);

  const hasValidSeries = Boolean(
    activeMomentum &&
      activeMomentum.enrichedSeries.some((p) => p.includedInAnalyticalPeriod)
  );
  const totalFamiliesText = hasValidSeries
    ? activeMomentum!.effectiveTotalFamilies.toLocaleString()
    : 'Unavailable';
  const cagrPct = activeMomentum?.effectiveCagrPct ?? null;
  const cagrText = cagrPct !== null ? `${cagrPct.toFixed(1)}%` : 'Unavailable';
  const latestYoyPct = activeMomentum?.latestYoyPct ?? null;
  const latestYoyText =
    latestYoyPct !== null ? `${latestYoyPct.toFixed(1)}%` : 'Unavailable';
  const cagrColor = activeMomentum
    ? STATUS_META[activeMomentum.status].color
    : STATUS_META.Grey.color;

  const groupedEvidence = EVIDENCE_GROUP_ORDER.map((group) => ({
    ...group,
    records: activeCommercialEvidence.filter((e) => e.kind === group.kind),
  })).filter((g) => g.records.length > 0);

  const linkedOppsForModal = selectedEvidenceRecord
    ? activeOpportunities.filter((opp) =>
        opp.evidenceIds.includes(selectedEvidenceRecord.id)
      )
    : [];

  const isEvidenceLoading = Boolean(
    isLiveMode && liveEvidenceLoadingByCluster[activeCluster.id]
  );
  const evidenceError = isLiveMode
    ? liveEvidenceErrorByCluster[activeCluster.id] ?? null
    : null;
  const attribution = isLiveMode
    ? liveAttributionByCluster[activeCluster.id] ?? null
    : null;

  const patentSourceLabel = !isLiveMode
    ? 'Synthetic Demo Data'
    : dataset?.sourceMode === 'live'
      ? 'Live BigQuery (DS03)'
      : dataset?.sourceMode === 'cached_real'
        ? 'Cached BigQuery (DS03)'
        : 'Unavailable (DS03)';

  return (
    <div className="space-y-6">
      {/* Slim Sticky Context & Filter Bar */}
      <div className="sticky top-14 z-20 -mx-6 border-b border-[#303034]/80 bg-[#09090B]/95 px-6 py-3 backdrop-blur-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Breadcrumb + Quick Anchors */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
            <nav
              aria-label="Breadcrumb"
              className="flex flex-wrap items-center gap-1.5 text-[#A1A1A6]"
            >
              <button
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'SET_SCREEN',
                    screen: 'S01',
                    targetSection: null,
                  })
                }
                className="transition-colors hover:text-[#F5F5F7]"
              >
                Discover
              </button>
              <span aria-hidden="true" className="text-[#303034]">
                /
              </span>
              <span className="text-[#A1A1A6]">{activeDomain.name}</span>
              <span aria-hidden="true" className="text-[#303034]">
                /
              </span>
              <span className="font-medium text-[#F5F5F7]">
                {activeCluster.name}
              </span>
            </nav>

            <div className="hidden items-center gap-3 border-l border-[#303034] pl-4 text-xs lg:flex">
              <a
                href="#megatrend"
                onClick={() =>
                  dispatch({
                    type: 'SET_SCREEN',
                    screen: 'S02',
                    targetSection: 'megatrend',
                  })
                }
                className={`transition-colors hover:text-[#F5F5F7] ${
                  resolvedTargetDomId === 'megatrend'
                    ? 'text-[#2997FF]'
                    : 'text-[#8E8E93]'
                }`}
              >
                Megatrend
              </a>
              <a
                href="#growth"
                onClick={() =>
                  dispatch({
                    type: 'SET_SCREEN',
                    screen: 'S02',
                    targetSection: 'growth',
                  })
                }
                className={`transition-colors hover:text-[#F5F5F7] ${
                  resolvedTargetDomId === 'growth'
                    ? 'text-[#2997FF]'
                    : 'text-[#8E8E93]'
                }`}
              >
                Patent growth
              </a>
              <a
                href="#commercial"
                onClick={() =>
                  dispatch({
                    type: 'SET_SCREEN',
                    screen: 'S02',
                    targetSection: 'commercial',
                  })
                }
                className={`transition-colors hover:text-[#F5F5F7] ${
                  resolvedTargetDomId === 'commercial'
                    ? 'text-[#2997FF]'
                    : 'text-[#8E8E93]'
                }`}
              >
                Commercial evidence
              </a>
            </div>
          </div>

          {/* Date Filters + Back to Screener */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#1E446B] bg-[#0E243B] px-3 py-1 text-xs font-medium text-[#2997FF]">
              <label htmlFor="s02-start-year" className="sr-only">
                Start year
              </label>
              <select
                id="s02-start-year"
                value={state.startYear}
                onChange={(e) =>
                  dispatch({
                    type: 'SET_YEAR_RANGE',
                    startYear: Number(e.target.value),
                    endYear: state.endYear,
                  })
                }
                className="cursor-pointer bg-transparent text-xs font-semibold text-[#5CB2FF] tabular-nums focus:outline-none"
              >
                {yearsOptions
                  .filter((y) => y <= state.endYear)
                  .map((y) => (
                    <option key={y} value={y} className="bg-[#171719] text-[#F5F5F7]">
                      {y}
                    </option>
                  ))}
              </select>
              <span aria-hidden="true" className="text-[#5CB2FF]/70">
                –
              </span>
              <label htmlFor="s02-end-year" className="sr-only">
                End year
              </label>
              <select
                id="s02-end-year"
                value={state.endYear}
                onChange={(e) =>
                  dispatch({
                    type: 'SET_YEAR_RANGE',
                    startYear: state.startYear,
                    endYear: Number(e.target.value),
                  })
                }
                className="cursor-pointer bg-transparent text-xs font-semibold text-[#5CB2FF] tabular-nums focus:outline-none"
              >
                {yearsOptions
                  .filter((y) => y >= state.startYear)
                  .map((y) => (
                    <option key={y} value={y} className="bg-[#171719] text-[#F5F5F7]">
                      {y}
                    </option>
                  ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() =>
                dispatch({
                  type: 'SET_SCREEN',
                  screen: 'S01',
                  targetSection: null,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#303034] bg-[#171719] px-3.5 py-1.5 text-xs font-medium text-[#F5F5F7] transition-colors hover:border-[#2997FF] hover:bg-[#222224] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Screener</span>
            </button>
          </div>
        </div>
      </div>

      {/* Editorial Header + Megatrend Context Section */}
      <section
        id="megatrend"
        tabIndex={-1}
        className={`scroll-mt-32 rounded-[16px] outline-none transition-colors ${
          resolvedTargetDomId === 'megatrend'
            ? 'ring-1 ring-[#2997FF]/40 ring-offset-8 ring-offset-[#09090B]'
            : ''
        }`}
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[32px] font-semibold tracking-tight leading-[1.12] text-[#F5F5F7] sm:text-[38px]">
              Technology analysis
            </h1>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px]">
              <span className="font-semibold text-[#F5F5F7]">
                Megatrend context
              </span>
              {activeMegatrend ? (
                <>
                  <span className="text-[#A1A1A6]">
                    {activeMegatrend.name}
                    {activeMegatrend.originalTerm &&
                    activeMegatrend.originalTerm !== activeMegatrend.name
                      ? ` (${activeMegatrend.originalTerm})`
                      : ''}
                  </span>
                  {activeSubtrend && (
                    <>
                      <span aria-hidden="true" className="text-[#8E8E93]">
                        →
                      </span>
                      <span className="text-[#A1A1A6]">{activeSubtrend.name}</span>
                    </>
                  )}
                  {activeMarketNeed && (
                    <>
                      <span aria-hidden="true" className="text-[#8E8E93]">
                        →
                      </span>
                      <span className="text-[#A1A1A6]">
                        {activeMarketNeed.name}
                      </span>
                    </>
                  )}
                  <span className="text-xs text-[#8E8E93]">
                    (
                    {isLiveMode
                      ? 'DS01 Reference Taxonomy · AI-inferred relationship'
                      : isMegatrendUserSelected
                        ? 'Selected via megatrend browse'
                        : 'Resolved from cluster context'}
                    )
                  </span>
                </>
              ) : (
                <span className="text-[#8E8E93]">
                  Megatrend metadata unavailable for this cluster.
                </span>
              )}
            </div>

            {isLiveMode && activeDomain.megatrendAlignmentRationale && (
              <div className="mt-2.5 space-y-1 text-xs text-[#A1A1A6]">
                <p>{activeDomain.megatrendAlignmentRationale}</p>
                {activeMarketNeed?.supportingSources &&
                  activeMarketNeed.supportingSources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[#8E8E93]">Megatrend sources:</span>
                      {activeMarketNeed.supportingSources.slice(0, 3).map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#2997FF] hover:underline"
                        >
                          <span>{src.title}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  )}
              </div>
            )}
          </div>

          <p className="text-xs text-[#8E8E93] tabular-nums">
            {activeDomain.name} · {activeCluster.id} ·{' '}
            {isLiveMode ? 'Live Intelligence' : 'Synthetic Demo Data'}
          </p>
        </div>
      </section>

      {/* Technology Landscape Treemap */}
      <section
        id="technology-landscape"
        aria-label="Technology landscape treemap"
        className="rounded-[20px] border border-[#303034] bg-[#171719] p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[19px] font-semibold tracking-tight text-[#F5F5F7]">
            Technology landscape
          </h2>
          <p className="text-xs text-[#A1A1A6]">
            Size: family volume ({state.startYear}–{state.endYear}) · Colour: CAGR ·{' '}
            <span className="text-[#8E8E93]">{patentSourceLabel}</span>
          </p>
        </div>

        <div className="mt-4">
          <DomainTreemap
            clusters={domainClusters}
            momentumByClusterId={momentumByClusterId}
            selectedClusterId={activeCluster.id}
            startYear={state.startYear}
            endYear={state.endYear}
            overlapDisclosure={activeDomain.clusterOverlapDisclosure}
            onSelectCluster={(clusterId) =>
              dispatch({
                type: 'SELECT_CLUSTER',
                clusterId,
                discoveryMethod: 'cluster',
              })
            }
          />
        </div>
      </section>

      {/* Main Two-Column Split: Patent Growth (Left) + Commercial Evidence (Right) */}
      <div className="grid items-stretch gap-5 lg:grid-cols-12">
        {/* Patent Growth Section */}
        <section
          id="growth"
          tabIndex={-1}
          aria-label="Patent growth analysis"
          className={`scroll-mt-32 flex flex-col justify-between rounded-[20px] border bg-[#171719] p-6 outline-none transition-colors lg:col-span-7 ${
            resolvedTargetDomId === 'growth'
              ? 'border-[#2997FF]/45'
              : 'border-[#303034]'
          }`}
        >
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[20px] font-semibold tracking-tight text-[#F5F5F7]">
                Patent growth
              </h2>
              <p className="text-xs text-[#8E8E93] tabular-nums">
                {activeCluster.name} ({activeCluster.id}) · {patentSourceLabel}
              </p>
            </div>

            {/* Three Direct Historical Metrics */}
            <div className="mt-4 grid grid-cols-3 gap-4 border-b border-[#303034]/70 pb-5">
              <div>
                <p
                  className={`text-[26px] font-semibold tracking-tight tabular-nums sm:text-[30px] ${
                    totalFamiliesText === 'Unavailable' ? 'text-[#8E8E93]' : 'text-[#F5F5F7]'
                  }`}
                >
                  {totalFamiliesText}
                </p>
                <p className="mt-0.5 text-xs text-[#A1A1A6]">Patent families</p>
              </div>

              <div>
                <p
                  className="text-[26px] font-semibold tracking-tight tabular-nums sm:text-[30px]"
                  style={{ color: cagrColor }}
                >
                  {cagrText}
                </p>
                <p className="mt-0.5 text-xs text-[#A1A1A6] tabular-nums">
                  {state.startYear}–{state.endYear} CAGR
                </p>
              </div>

              <div>
                <p
                  className={`text-[26px] font-semibold tracking-tight tabular-nums sm:text-[30px] ${
                    latestYoyText === 'Unavailable' ? 'text-[#8E8E93]' : 'text-[#F5F5F7]'
                  }`}
                >
                  {latestYoyText}
                </p>
                <p className="mt-0.5 text-xs text-[#A1A1A6]">Latest YoY</p>
              </div>
            </div>

            {/* Explicit Unavailable / Missing Years Notice */}
            {(!dataset || dataset.sourceMode === 'unavailable' || cagrPct === null || latestYoyPct === null) && (
              <div className="mt-4 rounded-[12px] bg-[#222224] px-4 py-3 text-xs text-[#E5B567]">
                {dataset?.unavailableReason ? (
                  <div className="space-y-2">
                    <p>
                      <strong className="text-[#F5F5F7]">DS03 BigQuery Patent Data Unavailable:</strong>{' '}
                      {dataset.unavailableReason}
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      {onOpenSources && (
                        <button
                          type="button"
                          onClick={onOpenSources}
                          className="font-medium text-[#2997FF] hover:underline"
                        >
                          Open Source Register / Import WIPO CSV
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDataMode('synthetic')}
                        className="font-medium text-[#A1A1A6] hover:text-[#F5F5F7] hover:underline"
                      >
                        Switch to Synthetic Demo Data
                      </button>
                    </div>
                  </div>
                ) : !dataset ? (
                  'Patent family series data is missing for this cluster.'
                ) : (
                  'CAGR and Latest YoY are unavailable because fewer than two annual observations (or a zero base count) fall inside the selected date range.'
                )}
              </div>
            )}

            {/* Chart Panel */}
            <div className="mt-5">
              <PatentTrajectoryChart
                series={activeMomentum?.enrichedSeries ?? []}
                clusterName={activeCluster.name}
                status={activeMomentum?.status ?? 'Grey'}
                startYear={state.startYear}
                endYear={state.endYear}
              />
            </div>

            {/* Conditional S-Curve Diagnostic (Live mode only; never forced) */}
            {isLiveMode && hasValidSeries && activeMomentum && (
              <div className="mt-4 rounded-[12px] border border-[#303034]/80 bg-[#0F0F12] px-3.5 py-2.5 text-[11px] text-[#A1A1A6]">
                <span className="font-medium text-[#F5F5F7]">
                  Conditional S-curve assessment:{' '}
                </span>
                {activeMomentum.sCurveValidation.reason}
              </div>
            )}

            {/* Representative Patent Publications from BigQuery (P05.3) */}
            {isLiveMode &&
              dataset?.representativePublications &&
              dataset.representativePublications.length > 0 && (
                <div className="mt-4 border-t border-[#303034]/70 pt-4">
                  <p className="text-xs font-medium text-[#F5F5F7]">
                    Representative Patent Publications (DS03 BigQuery)
                  </p>
                  <ul className="mt-2 space-y-2 text-xs">
                    {dataset.representativePublications.slice(0, 4).map((pub) => (
                      <li
                        key={pub.publicationNumber}
                        className="rounded-[10px] bg-[#222224]/70 px-3 py-2"
                      >
                        <p className="font-mono text-[11px] text-[#5CB2FF]">
                          {pub.publicationNumber} · Family {pub.familyId} · Priority{' '}
                          {pub.priorityDate} ({pub.countryCode})
                        </p>
                        <p className="mt-0.5 text-[#F5F5F7]">{pub.title}</p>
                        {pub.assignees.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-[#8E8E93]">
                            Assignee(s): {pub.assignees.join(', ')}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            {/* DS06 WIPO Fallback Summary (if user imported a WIPO file while BQ is unavailable) */}
            {isLiveMode && !hasValidSeries && wipoImported && (
              <div className="mt-4 rounded-[12px] border border-[#303034] bg-[#222224]/60 p-3.5 text-xs">
                <p className="font-medium text-[#F5F5F7]">
                  DS06 WIPO Fallback File Loaded: {wipoImported.fileName}
                </p>
                <p className="mt-1 text-[11px] text-[#E5B567]">
                  {wipoImported.unitWarning} {wipoImported.granularityWarning}
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 space-y-1 border-t border-[#303034]/60 pt-3 text-[11px] text-[#8E8E93]">
            {isLiveMode && activeCluster.classificationMapping ? (
              <>
                <p>
                  CPC/IPC mapping: {activeCluster.classificationMapping.cpcCodes.join(', ')}{' '}
                  ({activeCluster.classificationMapping.mappingMethodology})
                </p>
                <p>
                  {dataset?.datasetFreshness
                    ? `BigQuery table updated ${dataset.datasetFreshness.slice(0, 10)} · `
                    : ''}
                  {dataset?.bigqueryDryRunBytes
                    ? `Dry-run scan: ${(dataset.bigqueryDryRunBytes / 1e9).toFixed(2)} GB · `
                    : ''}
                  Simple patent families by earliest valid priority year. No maturity claims from
                  incomplete recent years.
                </p>
              </>
            ) : (
              <p>
                Historical synthetic counts ({dataset?.dateBasis ?? 'earliest_priority_year'}).
                Provisional demo CAGR thresholds: ≥10% green · 5%–&lt;10% amber · &lt;5%
                red. No extrapolation or maturity stage claims.
              </p>
            )}
          </div>
        </section>

        {/* Commercial Evidence Section */}
        <section
          id="commercial"
          tabIndex={-1}
          aria-label="Commercial evidence"
          className={`scroll-mt-32 flex flex-col justify-between rounded-[20px] border bg-[#171719] p-6 outline-none transition-colors lg:col-span-5 ${
            resolvedTargetDomId === 'commercial'
              ? 'border-[#2997FF]/45'
              : 'border-[#303034]'
          }`}
        >
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[20px] font-semibold tracking-tight text-[#F5F5F7]">
                Commercial evidence
              </h2>
              <div className="flex items-center gap-2 text-xs text-[#8E8E93]">
                <span>
                  {isLiveMode
                    ? attribution?.cached
                      ? 'Cached DS07'
                      : 'Live DS07'
                    : `Cluster ${activeCluster.id} · All dates`}
                </span>
                {isLiveMode && (
                  <button
                    type="button"
                    disabled={isEvidenceLoading}
                    onClick={() => void loadLiveCommercialEvidence(activeCluster.id, true)}
                    aria-label="Refresh grounded commercial evidence"
                    className="inline-flex items-center gap-1 text-[#2997FF] hover:underline disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${isEvidenceLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Refresh</span>
                  </button>
                )}
              </div>
            </div>

            {isEvidenceLoading ? (
              <div className="mt-5 space-y-3">
                <p className="text-xs text-[#5CB2FF]">
                  Retrieving Google Search grounded commercial evidence (DS07)…
                </p>
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-16 animate-pulse rounded-[12px] bg-[#222224]"
                  />
                ))}
              </div>
            ) : evidenceError ? (
              <div className="mt-5 rounded-[14px] bg-[#222224] p-5 text-xs">
                <p className="font-medium text-[#E5B567]">
                  DS07 Grounded Commercial Evidence Unavailable
                </p>
                <p className="mt-1.5 leading-relaxed text-[#A1A1A6]">
                  {evidenceError}
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void loadLiveCommercialEvidence(activeCluster.id, true)}
                    className="font-medium text-[#2997FF] hover:underline"
                  >
                    Retry retrieval
                  </button>
                  <button
                    type="button"
                    onClick={() => setDataMode('synthetic')}
                    className="text-[#A1A1A6] hover:text-[#F5F5F7] hover:underline"
                  >
                    Switch to Synthetic Demo
                  </button>
                </div>
              </div>
            ) : groupedEvidence.length === 0 ? (
              <div className="mt-5 rounded-[14px] bg-[#222224] p-5 text-sm text-[#A1A1A6]">
                {isLiveMode
                  ? `No source-backed commercial evidence records were retrieved for ${activeCluster.name}.`
                  : `No commercial evidence records are linked to ${activeCluster.id}.`}
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#303034]/80">
                {groupedEvidence.map((group) => (
                  <div key={group.kind} className="py-3 first:pt-1">
                    {group.records.map((record) => (
                      <button
                        key={record.id}
                        type="button"
                        onClick={() => setSelectedEvidenceRecord(record)}
                        aria-label={`Open commercial evidence record ${record.id}: ${group.heading} — ${record.statement}`}
                        className="group flex w-full items-start justify-between gap-3 rounded-[10px] py-2 text-left transition-colors hover:bg-[#222224]/70 px-2 -mx-2"
                      >
                        <div className="min-w-0">
                          <p
                            className="text-xs font-medium"
                            style={{ color: group.color }}
                          >
                            {group.heading} ·{' '}
                            <span className="font-mono">{record.id}</span>
                            {!isLiveMode ? null : record.evidenceBasis === 'indirect_proxy' ? (
                              <span className="ml-1.5 font-normal text-[#8E8E93]">
                                · Indirect proxy
                              </span>
                            ) : record.direction === 'contradictory' &&
                              record.kind !== 'Barrier' ? (
                              <span className="ml-1.5 font-normal text-[#FF6961]">
                                · Contradictory
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-1 text-[15px] leading-snug text-[#F5F5F7]">
                            {record.statement.charAt(0).toUpperCase() +
                              record.statement.slice(1)}
                          </p>
                          {isLiveMode && record.sourceOrganization && (
                            <p className="mt-1 text-[11px] text-[#8E8E93]">
                              Source: {record.sourceOrganization}
                              {record.publicationDate ? ` (${record.publicationDate})` : ''}
                            </p>
                          )}
                        </div>
                        <ArrowUpRight
                          aria-hidden="true"
                          className="mt-1 h-4 w-4 shrink-0 text-[#2997FF] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        />
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {/* Required Google Search Grounding Attribution (DS07) */}
            {isLiveMode && attribution && attribution.sources.length > 0 && (
              <div className="mt-4 border-t border-[#303034]/70 pt-3">
                <p className="text-[11px] font-medium text-[#A1A1A6]">
                  Google Search Grounding Attribution ({attribution.sources.length} sources)
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  {attribution.sources.slice(0, 8).map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#2997FF] hover:underline"
                    >
                      <span className="max-w-[200px] truncate">{src.title}</span>
                      <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                  {attribution.sources.length > 8 && (
                    <span className="text-[#8E8E93]">
                      +{attribution.sources.length - 8} additional grounded sources
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 border-t border-[#303034]/70 pt-5">
            <p className="text-[11px] text-[#8E8E93]">
              {isLiveMode
                ? 'Click any evidence record to inspect its verified source URL and limitations. Barriers are never counted as positive commercial demand.'
                : 'Click any evidence ID to inspect the local synthetic record. Date filter changes do not filter commercial evidence.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'NAVIGATE_FROM_DIMENSION',
                    dimension: 'ip',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[#2997FF] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
              >
                <span>Identify Research Opportunities</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Commercial Evidence Record Modal */}
      <EvidenceRecordModal
        record={selectedEvidenceRecord}
        cluster={activeCluster}
        linkedOpportunities={linkedOppsForModal}
        onClose={() => setSelectedEvidenceRecord(null)}
        onInspectOpportunity={(oppId) => {
          setSelectedEvidenceRecord(null);
          dispatch({ type: 'SELECT_OPPORTUNITY', opportunityId: oppId });
          dispatch({
            type: 'SET_SCREEN',
            screen: 'S03',
            targetSection: 'opportunity-insights',
          });
        }}
      />
    </div>
  );
}
