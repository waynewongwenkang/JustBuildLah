import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, ChevronRight } from 'lucide-react';
import { ClusterEmptyPrompt } from '../components/ClusterEmptyPrompt';
import { DomainTreemap } from '../components/DomainTreemap';
import { EvidenceRecordModal } from '../components/EvidenceRecordModal';
import { PatentTrajectoryChart } from '../components/PatentTrajectoryChart';
import { STATUS_META } from '../components/StatusIndicator';
import { useInvestigation } from '../state/InvestigationContext';
import { resolveSectionDomId } from '../state/investigationState';
import type { CommercialEvidence, CommercialEvidenceKind } from '../types/foresight';

const EVIDENCE_GROUP_ORDER: Array<{
  kind: CommercialEvidenceKind;
  heading: string;
  color: string;
}> = [
  { kind: 'Need', heading: 'Market need', color: '#74D99F' },
  { kind: 'Demand', heading: 'Demand signal', color: '#74D99F' },
  { kind: 'Barrier', heading: 'Barrier', color: '#E5B567' },
];

export function S02Analysis() {
  const {
    state,
    dispatch,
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
                  <span className="text-[#A1A1A6]">{activeMegatrend.name}</span>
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
                    {isMegatrendUserSelected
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
          </div>

          <p className="text-xs text-[#8E8E93] tabular-nums">
            {activeDomain.name} · {activeCluster.id} · Synthetic Demo Data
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
            Size: family volume ({state.startYear}–{state.endYear}) · Colour: CAGR
          </p>
        </div>

        <div className="mt-4">
          <DomainTreemap
            clusters={domainClusters}
            momentumByClusterId={momentumByClusterId}
            selectedClusterId={activeCluster.id}
            startYear={state.startYear}
            endYear={state.endYear}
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
                {activeCluster.name} ({activeCluster.id})
              </p>
            </div>

            {/* Three Direct Historical Metrics */}
            <div className="mt-4 grid grid-cols-3 gap-4 border-b border-[#303034]/70 pb-5">
              <div>
                <p className="text-[26px] font-semibold tracking-tight text-[#F5F5F7] tabular-nums sm:text-[30px]">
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
                <p className="text-[26px] font-semibold tracking-tight text-[#F5F5F7] tabular-nums sm:text-[30px]">
                  {latestYoyText}
                </p>
                <p className="mt-0.5 text-xs text-[#A1A1A6]">Latest YoY</p>
              </div>
            </div>

            {/* Explicit Missing / Insufficient Years Notice */}
            {(!dataset || cagrPct === null || latestYoyPct === null) && (
              <div className="mt-4 rounded-[12px] bg-[#222224] px-4 py-3 text-xs text-[#E5B567]">
                {!dataset
                  ? 'Patent family series data is missing for this cluster.'
                  : 'CAGR and Latest YoY are unavailable because fewer than two annual observations (or a zero base count) fall inside the selected date range.'}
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
          </div>

          <p className="mt-4 border-t border-[#303034]/60 pt-3 text-[11px] text-[#8E8E93]">
            Historical synthetic counts ({dataset?.dateBasis ?? 'earliest_priority_year'}).
            Provisional demo CAGR thresholds: ≥10% green · 5%–&lt;10% amber · &lt;5%
            red. No extrapolation or maturity stage claims.
          </p>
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
              <p className="text-xs text-[#8E8E93]">
                Cluster {activeCluster.id} · All dates
              </p>
            </div>

            {groupedEvidence.length === 0 ? (
              <div className="mt-5 rounded-[14px] bg-[#222224] p-5 text-sm text-[#A1A1A6]">
                No commercial evidence records are linked to {activeCluster.id}.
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
                        aria-label={`Open local commercial evidence record ${record.id}: ${group.heading} — ${record.statement}`}
                        className="group flex w-full items-start justify-between gap-3 rounded-[10px] py-2 text-left transition-colors hover:bg-[#222224]/70 px-2 -mx-2"
                      >
                        <div className="min-w-0">
                          <p
                            className="text-xs font-medium"
                            style={{ color: group.color }}
                          >
                            {group.heading} ·{' '}
                            <span className="font-mono">{record.id}</span>
                          </p>
                          <p className="mt-1 text-[15px] leading-snug text-[#F5F5F7]">
                            {record.statement.charAt(0).toUpperCase() +
                              record.statement.slice(1)}
                          </p>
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
          </div>

          <div className="mt-6 border-t border-[#303034]/70 pt-5">
            <p className="text-[11px] text-[#8E8E93]">
              Click any evidence ID to inspect the local synthetic record. Date
              filter changes do not filter commercial evidence.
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

      {/* Local Commercial Evidence Record Modal (No fabricated external links) */}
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
