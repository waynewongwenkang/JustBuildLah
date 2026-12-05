import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { STATUS_META } from '../components/StatusIndicator';
import { searchTechnologyClusters } from '../engine/search';
import { useInvestigation } from '../state/InvestigationContext';
import type { AnalyticalStatus, AssessmentDimensionId } from '../types/foresight';

interface S01ScreenerProps {
  onOpenSources?: () => void;
}

const SYNTHETIC_SUGGESTED_SEARCHES = ['Water treatment', 'Energy storage'] as const;
const LIVE_SUGGESTED_SEARCHES = [
  'Water treatment',
  'Advanced membrane materials',
  'Energy storage',
  'Green hydrogen',
] as const;

function formatDimensionStatusLabel(
  dimension: AssessmentDimensionId,
  status: AnalyticalStatus,
  cagrPct: number | null
): string {
  if (dimension === 'momentum') {
    if (cagrPct === null || status === 'Grey') {
      return 'Unavailable';
    }
    return `${cagrPct.toFixed(1)}% CAGR`;
  }

  if (dimension === 'megatrend') {
    if (status === 'Green') return 'Aligned';
    if (status === 'Amber') return 'Mixed signals';
    if (status === 'Red') return 'Unfavourable';
    return 'Insufficient evidence';
  }

  if (dimension === 'ip') {
    if (status === 'Green') return 'Promising';
    if (status === 'Amber') return 'Mixed signals';
    if (status === 'Red') return 'Unfavourable';
    return 'Insufficient evidence';
  }

  // Commercial demand
  if (status === 'Green') return 'Favourable';
  if (status === 'Amber') return 'Mixed signals';
  if (status === 'Red') return 'Unfavourable';
  return 'Insufficient evidence';
}

export function S01Screener({ onOpenSources }: S01ScreenerProps) {
  const {
    state,
    dispatch,
    isLiveMode,
    setDataMode,
    isLoadingData,
    megatrends,
    marketNeeds,
    domains,
    clusters,
    momentumByClusterId,
    demandStatusByClusterId,
    ipStatusByClusterId,
    allCommercialEvidence,
    allOpportunities,
    liveSearchMeta,
    liveEvidenceLoadingByCluster,
    liveEvidenceStatusByCluster,
    liveEvidenceErrorByCluster,
    liveAttributionByCluster,
    liveOpportunitiesLoadingByCluster,
    liveOpportunitiesErrorByCluster,
    runLiveSearch,
    loadLiveCommercialEvidence,
    loadLiveOpportunities,
  } = useInvestigation();

  const [isBrowseOpen, setIsBrowseOpen] = useState(
    Boolean(state.selectedMegatrendId || state.selectedMarketNeedId)
  );
  const searchInputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (state.selectedMegatrendId || state.selectedMarketNeedId) {
      setIsBrowseOpen(true);
    }
  }, [state.selectedMegatrendId, state.selectedMarketNeedId]);

  const matchedRows = isLiveMode
    ? clusters
        .map((cluster) => {
          const domain = domains.find((d) => d.id === cluster.domainId);
          if (!domain) return null;
          if (state.selectedMegatrendId && domain.megatrendId !== state.selectedMegatrendId) {
            return null;
          }
          if (state.selectedMarketNeedId && domain.marketNeedId !== state.selectedMarketNeedId) {
            return null;
          }
          return {
            cluster,
            domain,
            megatrend: megatrends.find((m) => m.id === domain.megatrendId) ?? null,
            marketNeed: marketNeeds.find((n) => n.id === domain.marketNeedId) ?? null,
            matchReason: 'domain_match' as const,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null)
    : searchTechnologyClusters({
        query: state.searchQuery,
        selectedMegatrendId: state.selectedMegatrendId,
        selectedMarketNeedId: state.selectedMarketNeedId,
        domains,
        clusters,
        megatrends,
        marketNeeds,
      });

  const visibleMarketNeeds = state.selectedMegatrendId
    ? marketNeeds.filter((n) => n.megatrendId === state.selectedMegatrendId)
    : marketNeeds;

  const activeMegatrendObj = state.selectedMegatrendId
    ? megatrends.find((m) => m.id === state.selectedMegatrendId) ?? null
    : null;
  const activeNeedObj = state.selectedMarketNeedId
    ? marketNeeds.find((n) => n.id === state.selectedMarketNeedId) ?? null
    : null;

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const current = state.searchQuery.trim();
    if (isLiveMode) {
      if (current) {
        void runLiveSearch(current, false);
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      return;
    }
    dispatch({ type: 'SET_SEARCH_QUERY', query: current });
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function handleSuggestedSearch(term: string) {
    if (state.selectedMegatrendId) {
      dispatch({ type: 'SELECT_MEGATREND', megatrendId: null });
    }
    if (state.selectedMarketNeedId) {
      dispatch({ type: 'SELECT_MARKET_NEED', marketNeedId: null });
    }
    if (isLiveMode) {
      void runLiveSearch(term, false);
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    dispatch({ type: 'SET_SEARCH_QUERY', query: term });
    searchInputRef.current?.focus();
  }

  const suggestedList = isLiveMode
    ? LIVE_SUGGESTED_SEARCHES
    : SYNTHETIC_SUGGESTED_SEARCHES;

  const isStaleLiveQuery =
    isLiveMode &&
    Boolean(liveSearchMeta.activeQuery) &&
    state.searchQuery.trim().toLowerCase() !==
      (liveSearchMeta.activeQuery ?? '').trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Search-First Centered Hero */}
      <section className="mx-auto max-w-[920px] pt-2 text-center sm:pt-3">
        <p className="text-[12px] font-medium tracking-[0.08em] text-[#A1A1A6]">
          Strategic technology intelligence ·{' '}
          {isLiveMode ? 'Live Intelligence Mode' : 'Synthetic Demo Data'}
        </p>

        <h1 className="mt-2.5 text-[36px] font-semibold tracking-tight leading-[1.08] text-[#F5F5F7] sm:text-[46px]">
          Find your next technology opportunity.
        </h1>

        <p className="mt-2.5 text-[15px] text-[#A1A1A6] sm:text-[17px]">
          Search a technology domain. See its outlook. Explore the evidence.
        </p>

        {/* Wide Rounded Search Bar + Analyse CTA */}
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          aria-label="Search technology domains and clusters"
          className="mx-auto mt-5 flex max-w-[740px] items-center rounded-full border border-[#303034] bg-[#171719] p-1.5 pl-5 transition-colors focus-within:border-[#2997FF]"
        >
          <Search
            aria-hidden="true"
            className="h-5 w-5 shrink-0 text-[#8E8E93]"
          />
          <label htmlFor="s01-search-input" className="sr-only">
            Search technology domains or clusters
          </label>
          <input
            ref={searchInputRef}
            id="s01-search-input"
            type="text"
            inputMode="search"
            role="searchbox"
            value={state.searchQuery}
            onChange={(e) =>
              dispatch({ type: 'SET_SEARCH_QUERY', query: e.target.value })
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && isLiveMode && !liveSearchMeta.isSearching) {
                const current = state.searchQuery.trim();
                if (current) {
                  e.preventDefault();
                  void runLiveSearch(current, false);
                  resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
              }
            }}
            placeholder={
              isLiveMode
                ? 'Search any technology domain (e.g. Water treatment, Solid-state batteries, Perovskite solar)...'
                : 'Search a domain or cluster (e.g. Water treatment, batteries)...'
            }
            className="min-w-0 flex-1 bg-transparent px-3 py-2 text-[16px] text-[#F5F5F7] placeholder:text-[#8E8E93] focus:outline-none"
          />
          {state.searchQuery && (
            <button
              type="button"
              onClick={() => dispatch({ type: 'SET_SEARCH_QUERY', query: '' })}
              aria-label="Clear search query"
              className="mr-1.5 rounded-full p-1.5 text-[#8E8E93] transition-colors hover:bg-[#222224] hover:text-[#F5F5F7]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="submit"
            disabled={isLiveMode && (liveSearchMeta.isSearching || !state.searchQuery.trim())}
            className="rounded-full bg-[#2997FF] px-7 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isLiveMode && liveSearchMeta.isSearching ? 'Analysing…' : 'Analyse'}
          </button>
        </form>

        {/* Suggested Searches & Expandable Browse Megatrends */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px]">
          <div className="flex flex-wrap items-center justify-center gap-2 text-[#A1A1A6]">
            <span>Suggested:</span>
            {suggestedList.map((suggestion, idx) => {
              const isCurrent =
                state.searchQuery.trim().toLowerCase() ===
                suggestion.toLowerCase();
              return (
                <span key={suggestion} className="inline-flex items-center gap-2">
                  {idx > 0 && (
                    <span aria-hidden="true" className="text-[#303034]">
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSuggestedSearch(suggestion)}
                    className={`transition-colors whitespace-nowrap ${
                      isCurrent
                        ? 'font-medium text-[#F5F5F7] underline underline-offset-4'
                        : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {suggestion}
                  </button>
                </span>
              );
            })}
          </div>

          <span aria-hidden="true" className="hidden text-[#303034] sm:inline">
            |
          </span>

          <button
            type="button"
            aria-expanded={isBrowseOpen}
            aria-controls="megatrend-browser-panel"
            onClick={() => setIsBrowseOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 font-medium text-[#2997FF] transition-opacity hover:opacity-85 whitespace-nowrap"
          >
            <span>Browse global megatrends</span>
            {isBrowseOpen ? (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Expandable Browse Megatrends Drawer */}
        {isBrowseOpen && (
          <div
            id="megatrend-browser-panel"
            className="mx-auto mt-5 max-w-[780px] rounded-[18px] border border-[#303034] bg-[#171719] p-5 text-left"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#A1A1A6]">
                {isLiveMode
                  ? 'DS01 Zukunftsinstitut Megatrend Map 2025 (Reference Taxonomy)'
                  : 'Filter by megatrend and market need'}
              </p>
              {(state.selectedMegatrendId || state.selectedMarketNeedId) && (
                <button
                  type="button"
                  onClick={() => {
                    dispatch({ type: 'SELECT_MEGATREND', megatrendId: null });
                    dispatch({ type: 'SELECT_MARKET_NEED', marketNeedId: null });
                  }}
                  className="text-xs font-medium text-[#2997FF] hover:underline"
                >
                  Clear megatrend filters
                </button>
              )}
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs text-[#8E8E93]">Megatrend</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={state.selectedMegatrendId === null}
                    onClick={() =>
                      dispatch({ type: 'SELECT_MEGATREND', megatrendId: null })
                    }
                    className={`rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      state.selectedMegatrendId === null
                        ? 'bg-[#2997FF] text-white'
                        : 'bg-[#222224] text-[#A1A1A6] hover:text-[#F5F5F7]'
                    }`}
                  >
                    All megatrends
                  </button>
                  {megatrends.map((mt) => {
                    const isSelected = state.selectedMegatrendId === mt.id;
                    return (
                      <button
                        key={mt.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          const nextMtId = isSelected ? null : mt.id;
                          dispatch({
                            type: 'SELECT_MEGATREND',
                            megatrendId: nextMtId,
                          });
                          if (isLiveMode && nextMtId) {
                            const hasMatchingDomain = domains.some(
                              (d) => d.megatrendId === nextMtId
                            );
                            if (!hasMatchingDomain) {
                              dispatch({ type: 'SELECT_MEGATREND', megatrendId: null });
                              void runLiveSearch(mt.name, false);
                            }
                          }
                        }}
                        className={`rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'bg-[#2997FF] text-white'
                            : 'bg-[#222224] text-[#A1A1A6] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {mt.name}
                        {mt.originalTerm && mt.originalTerm !== mt.name
                          ? ` (${mt.originalTerm})`
                          : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              {visibleMarketNeeds.length > 0 && (
                <div className="border-t border-[#303034]/80 pt-3.5">
                  <p className="text-xs text-[#8E8E93]">Market need</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-pressed={state.selectedMarketNeedId === null}
                      onClick={() =>
                        dispatch({
                          type: 'SELECT_MARKET_NEED',
                          marketNeedId: null,
                        })
                      }
                      className={`rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        state.selectedMarketNeedId === null
                          ? 'bg-[#303034] text-[#F5F5F7]'
                          : 'bg-[#222224] text-[#A1A1A6] hover:text-[#F5F5F7]'
                      }`}
                    >
                      All needs
                    </button>
                    {visibleMarketNeeds.map((need) => {
                      const isSelected = state.selectedMarketNeedId === need.id;
                      return (
                        <button
                          key={need.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() =>
                            dispatch({
                              type: 'SELECT_MARKET_NEED',
                              marketNeedId: isSelected ? null : need.id,
                            })
                          }
                          className={`rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            isSelected
                              ? 'bg-[#2997FF] text-white'
                              : 'bg-[#222224] text-[#A1A1A6] hover:text-[#F5F5F7]'
                          }`}
                        >
                          {need.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Live Intelligence Source Diagnostics Strip (Only in Live Mode) */}
      {isLiveMode && liveSearchMeta.diagnostics && (
        <div className="rounded-[16px] border border-[#303034] bg-[#171719] px-5 py-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="text-[#A1A1A6]">
                DS04/DS05 Mapping:{' '}
                <strong className="text-[#F5F5F7]">
                  {liveSearchMeta.diagnostics.classificationSource}
                </strong>
              </span>
              <span className="text-[#A1A1A6]">
                DS03 BigQuery Patents:{' '}
                <strong
                  className={
                    liveSearchMeta.diagnostics.bigqueryDataRetrieved
                      ? 'text-[#74D99F]'
                      : 'text-[#E5B567]'
                  }
                >
                  {liveSearchMeta.diagnostics.bigqueryDataRetrieved
                    ? liveSearchMeta.cached
                      ? 'Cached real data'
                      : 'Live retrieved'
                    : 'Unavailable'}
                </strong>
              </span>
              <span className="text-[#A1A1A6]">
                DS01/DS02 Megatrends:{' '}
                <strong className="text-[#5CB2FF]">
                  {liveSearchMeta.diagnostics.megatrendMode === 'live'
                    ? 'Reference + Live Grounded'
                    : 'Reference Taxonomy'}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-3">
              {liveSearchMeta.activeQuery && (
                <button
                  type="button"
                  disabled={liveSearchMeta.isSearching}
                  onClick={() => void runLiveSearch(liveSearchMeta.activeQuery!, true)}
                  className="inline-flex items-center gap-1 text-[#2997FF] hover:underline disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${liveSearchMeta.isSearching ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>
              )}
              {onOpenSources && (
                <button
                  type="button"
                  onClick={onOpenSources}
                  className="text-[#A1A1A6] hover:text-[#F5F5F7] hover:underline"
                >
                  Inspect diagnostics
                </button>
              )}
            </div>
          </div>

          {liveSearchMeta.diagnostics.bigqueryError && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#303034]/70 pt-2.5 text-[11px] text-[#E5B567]">
              <span>
                DS03 BigQuery unavailable: {liveSearchMeta.diagnostics.bigqueryError} (Patent
                momentum displays Unavailable rather than substituting synthetic data.)
              </span>
              <button
                type="button"
                onClick={() => setDataMode('synthetic')}
                className="font-medium text-[#2997FF] hover:underline whitespace-nowrap"
              >
                Switch to Synthetic Demo
              </button>
            </div>
          )}
        </div>
      )}

      {/* Immediate Results Section: Technology Outlook */}
      <section
        ref={resultsRef}
        aria-label="Technology outlook results"
        className="space-y-4 pt-1"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="text-[24px] font-semibold tracking-tight text-[#F5F5F7] sm:text-[28px]">
              Technology outlook
            </h2>
            {(activeMegatrendObj || activeNeedObj) && (
              <span className="text-xs text-[#A1A1A6]">
                Filtered by{' '}
                {[activeMegatrendObj?.name, activeNeedObj?.name]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
            {isStaleLiveQuery && (
              <span className="text-xs text-[#E5B567]">
                Press Analyse to retrieve live intelligence for “{state.searchQuery.trim()}”
              </span>
            )}
          </div>

          <p className="text-[13px] text-[#A1A1A6] tabular-nums">
            {isLiveMode && liveSearchMeta.isSearching
              ? `Analysing live sources… · ${state.startYear}–${state.endYear}`
              : `${matchedRows.length} matching ${matchedRows.length === 1 ? 'cluster' : 'clusters'} · ${state.startYear}–${state.endYear}`}
          </p>
        </div>

        {isLoadingData || (isLiveMode && liveSearchMeta.isSearching) ? (
          <div className="space-y-4">
            {isLiveMode && (
              <p className="text-xs text-[#5CB2FF]">
                Mapping CPC/IPC classifications, querying Google Patents BigQuery (DS03), and
                evaluating DS01/DS02 megatrends…
              </p>
            )}
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-40 animate-pulse rounded-[20px] border border-[#303034] bg-[#171719]"
              />
            ))}
          </div>
        ) : isLiveMode && liveSearchMeta.error ? (
          <div className="rounded-[20px] border border-[#303034] bg-[#171719] p-8 text-center">
            <p className="text-xs font-medium uppercase tracking-wider text-[#E5B567]">
              Live Intelligence Unavailable
            </p>
            <h3 className="mt-2 text-lg font-semibold text-[#F5F5F7]">
              Could not complete live technology search
            </h3>
            <p className="mx-auto mt-2 max-w-xl text-sm text-[#A1A1A6]">
              {liveSearchMeta.error}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {state.searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => void runLiveSearch(state.searchQuery.trim(), true)}
                  className="rounded-full bg-[#2997FF] px-5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                >
                  Retry live search
                </button>
              )}
              <button
                type="button"
                onClick={() => setDataMode('synthetic')}
                className="rounded-full border border-[#303034] bg-[#222224] px-5 py-2 text-xs font-medium text-[#F5F5F7] transition-colors hover:border-[#2997FF]"
              >
                Switch to Synthetic Demo Data
              </button>
            </div>
          </div>
        ) : isLiveMode && !liveSearchMeta.activeQuery ? (
          <div className="rounded-[20px] border border-[#303034] bg-[#171719] p-10 text-center">
            <h3 className="text-lg font-semibold text-[#F5F5F7]">
              Run an explicit live technology search
            </h3>
            <p className="mx-auto mt-2 max-w-xl text-sm text-[#A1A1A6]">
              Live Intelligence Mode executes server-side CPC/IPC mapping (DS04/DS05), Google Patents
              BigQuery queries (DS03), DS01/DS02 megatrend alignment, and Google Search grounded
              commercial intelligence (DS07) on demand—never on every keystroke.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {LIVE_SUGGESTED_SEARCHES.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => handleSuggestedSearch(term)}
                  className="rounded-full border border-[#303034] bg-[#222224] px-4 py-2 text-xs font-medium text-[#F5F5F7] transition-colors hover:border-[#2997FF]"
                >
                  Analyse {term}
                </button>
              ))}
            </div>
          </div>
        ) : matchedRows.length === 0 ? (
          <div className="rounded-[20px] border border-[#303034] bg-[#171719] p-10 text-center">
            <h3 className="text-lg font-semibold text-[#F5F5F7]">
              No matching technology clusters found
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#A1A1A6]">
              No domains or clusters in the{' '}
              {isLiveMode ? 'active live result' : 'synthetic demonstration dataset'} match
              {state.searchQuery.trim()
                ? ` “${state.searchQuery.trim()}”`
                : ' the active filters'}
              . Try searching by domain, cluster name, or browsing megatrends.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {suggestedList.slice(0, 2).map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => handleSuggestedSearch(term)}
                  className="rounded-full border border-[#303034] bg-[#222224] px-4 py-2 text-xs font-medium text-[#F5F5F7] transition-colors hover:border-[#2997FF]"
                >
                  Search {term}
                </button>
              ))}
              <button
                type="button"
                onClick={() => dispatch({ type: 'RESET_FILTERS' })}
                className="rounded-full bg-[#2997FF] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              >
                Reset all filters
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {matchedRows.map(({ cluster, domain }) => {
              const momentum = momentumByClusterId[cluster.id];
              const momentumStatus: AnalyticalStatus =
                momentum?.status ?? 'Grey';
              const cagrPct = momentum?.effectiveCagrPct ?? null;
              const demandStatus =
                demandStatusByClusterId[cluster.id] ?? cluster.seededDemandStatus;
              const ipStatus =
                ipStatusByClusterId[cluster.id] ?? cluster.seededIpStatus;

              const clusterEvidence = allCommercialEvidence.filter(
                (e) => e.clusterId === cluster.id
              );
              const clusterOpps = allOpportunities.filter(
                (o) => o.clusterId === cluster.id
              );

              const evStatus = liveEvidenceStatusByCluster[cluster.id] ?? 'idle';
              const isEvLoading =
                isLiveMode &&
                (Boolean(liveEvidenceLoadingByCluster[cluster.id]) ||
                  evStatus === 'pending');
              const evError = liveEvidenceErrorByCluster[cluster.id] ?? null;

              const isOppLoading =
                isLiveMode &&
                (Boolean(liveOpportunitiesLoadingByCluster[cluster.id]) || isEvLoading);
              const oppError = liveOpportunitiesErrorByCluster[cluster.id] ?? null;

              // Grounded source count for Commercial Demand factual summary
              const uniqueSourceUrls = new Set<string>();
              for (const item of clusterEvidence) {
                if (item.sourceUrl) uniqueSourceUrls.add(item.sourceUrl);
              }
              for (const src of liveAttributionByCluster[cluster.id]?.sources ?? []) {
                if (src.url) uniqueSourceUrls.add(src.url);
              }
              const demandSourceCount =
                uniqueSourceUrls.size > 0
                  ? uniqueSourceUrls.size
                  : clusterEvidence.length;

              // Credible hypothesis & evidence ref counts for Research & IP factual summary
              const validEvIds = new Set(clusterEvidence.map((e) => e.id));
              const credibleOpps = clusterOpps.filter((o) => !o.isInsufficientEvidence);
              const referencedEvIds = new Set<string>();
              for (const opp of credibleOpps) {
                for (const id of opp.evidenceIds) {
                  if (validEvIds.size === 0 || validEvIds.has(id)) {
                    referencedEvIds.add(id);
                  }
                }
              }

              // Deduplicate CPC/IPC codes cleanly so codes like B01D67/ never appear twice
              const uniqueCpcIpcCodes = Array.from(
                new Set([
                  ...(cluster.classificationMapping?.cpcCodes ?? []),
                  ...(cluster.classificationMapping?.ipcCodes ?? []),
                  ...cluster.cpcIpcClassification,
                ])
              );

              // Commercial demand live label & factual summary
              const demandValueText = isLiveMode
                ? isEvLoading
                  ? 'Retrieving evidence…'
                  : demandStatus === 'Green'
                    ? 'Active demand'
                    : demandStatus === 'Amber'
                      ? 'Mixed signals'
                      : demandStatus === 'Red'
                        ? 'Unfavourable'
                        : evError
                          ? 'Retrieval failed'
                          : 'Insufficient evidence'
                : formatDimensionStatusLabel('demand', demandStatus, null);

              const demandDetailText = isLiveMode
                ? isEvLoading
                  ? 'DS07 Google Search grounding'
                  : clusterEvidence.length > 0
                    ? `${demandSourceCount} ${demandSourceCount === 1 ? 'source' : 'sources'}`
                    : evError
                      ? 'Unable to retrieve evidence'
                      : 'No qualifying sources found'
                : null;

              // Research & IP potential live label & factual summary
              const ipValueText = isLiveMode
                ? isOppLoading
                  ? 'Synthesising…'
                  : credibleOpps.length > 0
                    ? `${credibleOpps.length} ${credibleOpps.length === 1 ? 'hypothesis' : 'hypotheses'}`
                    : oppError
                      ? 'Synthesis failed'
                      : 'Insufficient evidence'
                : formatDimensionStatusLabel('ip', ipStatus, null);

              const ipDetailText = isLiveMode
                ? isOppLoading
                  ? 'DS08/DS09 evidence synthesis'
                  : credibleOpps.length > 0
                    ? `${referencedEvIds.size} evidence ${referencedEvIds.size === 1 ? 'ref' : 'refs'} · Hypothesis only`
                    : oppError
                      ? 'Unable to synthesise'
                      : 'Insufficient linked evidence'
                : null;

              const tiles: Array<{
                dimension: AssessmentDimensionId;
                label: string;
                status: AnalyticalStatus;
                valueText: string;
                detailText: string | null;
                isLoading: boolean;
                onRetry?: () => void;
                ctaText: string;
                ariaDescription: string;
              }> = [
                {
                  dimension: 'megatrend',
                  label: 'Megatrend alignment',
                  status: cluster.seededMegatrendStatus,
                  valueText: formatDimensionStatusLabel(
                    'megatrend',
                    cluster.seededMegatrendStatus,
                    null
                  ),
                  detailText: null,
                  isLoading: false,
                  ctaText: 'View analysis',
                  ariaDescription: `${cluster.name}, Megatrend alignment: ${formatDimensionStatusLabel(
                    'megatrend',
                    cluster.seededMegatrendStatus,
                    null
                  )}. Open Megatrend Context in S02.`,
                },
                {
                  dimension: 'momentum',
                  label: 'Technology momentum',
                  status: momentumStatus,
                  valueText: formatDimensionStatusLabel(
                    'momentum',
                    momentumStatus,
                    cagrPct
                  ),
                  detailText: null,
                  isLoading: false,
                  ctaText: 'View analysis',
                  ariaDescription: `${cluster.name}, Technology momentum: ${formatDimensionStatusLabel(
                    'momentum',
                    momentumStatus,
                    cagrPct
                  )} (${STATUS_META[momentumStatus].defaultLabel}). Open Patent Growth in S02.`,
                },
                {
                  dimension: 'demand',
                  label: 'Commercial demand',
                  status: isEvLoading ? 'Grey' : demandStatus,
                  valueText: demandValueText,
                  detailText: demandDetailText,
                  isLoading: isEvLoading,
                  onRetry:
                    isLiveMode && !isEvLoading && (demandStatus === 'Grey' || Boolean(evError))
                      ? () => void loadLiveCommercialEvidence(cluster.id, true)
                      : undefined,
                  ctaText: 'View analysis',
                  ariaDescription: `${cluster.name}, Commercial demand: ${demandValueText}${demandDetailText ? ` (${demandDetailText})` : ''}. Open Commercial Evidence in S02.`,
                },
                {
                  dimension: 'ip',
                  label: 'Research & IP potential',
                  status: isOppLoading ? 'Grey' : ipStatus,
                  valueText: ipValueText,
                  detailText: ipDetailText,
                  isLoading: isOppLoading,
                  onRetry:
                    isLiveMode && !isOppLoading && (ipStatus === 'Grey' || Boolean(oppError))
                      ? () => void loadLiveOpportunities(cluster.id, true)
                      : undefined,
                  ctaText: 'View analysis',
                  ariaDescription: `${cluster.name}, Research and IP potential: ${ipValueText}${ipDetailText ? ` (${ipDetailText})` : ''}. Open Opportunity Insights in S03.`,
                },
              ];

              return (
                <article
                  key={cluster.id}
                  className="rounded-[20px] border border-[#303034] bg-[#171719] p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <h3 className="text-[19px] font-semibold tracking-tight text-[#F5F5F7] sm:text-[20px]">
                        {cluster.name}
                      </h3>
                      {isLiveMode && uniqueCpcIpcCodes.length > 0 && (
                        <p className="mt-1 font-mono text-[11px] text-[#8E8E93]">
                          CPC/IPC: {uniqueCpcIpcCodes.slice(0, 6).join(', ')}
                          {cluster.classificationMapping
                            ? ` · Confidence: ${cluster.classificationMapping.mappingConfidence}`
                            : ''}
                        </p>
                      )}
                    </div>
                    <p className="text-[13px] text-[#A1A1A6] tabular-nums">
                      {domain.name} / {cluster.id}
                    </p>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {tiles.map((tile) => {
                      const statusColor = tile.isLoading
                        ? '#A1A1A6'
                        : STATUS_META[tile.status].color;
                      const navigateTile = () =>
                        dispatch({
                          type: 'NAVIGATE_FROM_TILE',
                          domainId: domain.id,
                          clusterId: cluster.id,
                          dimension: tile.dimension,
                        });

                      return (
                        <div
                          key={tile.dimension}
                          role="button"
                          tabIndex={0}
                          aria-label={tile.ariaDescription}
                          onClick={navigateTile}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              navigateTile();
                            }
                          }}
                          className="group flex cursor-pointer flex-col justify-between rounded-[14px] border border-[#303034]/80 bg-[#1D1D20] px-4 py-3.5 text-left transition-colors hover:border-[#2997FF]/80 hover:bg-[#222224] focus:outline-none focus-visible:border-[#2997FF]"
                        >
                          <div>
                            <p className="text-[13px] text-[#A1A1A6]">
                              {tile.label}
                            </p>
                            <div
                              className="mt-2 flex items-center gap-2 text-[16px] font-semibold tabular-nums"
                              style={{ color: statusColor }}
                            >
                              {tile.isLoading ? (
                                <RefreshCw
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 shrink-0 animate-spin text-[#8E8E93]"
                                />
                              ) : (
                                <span
                                  aria-hidden="true"
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: statusColor }}
                                />
                              )}
                              <span>{tile.valueText}</span>
                            </div>
                            {tile.detailText && (
                              <p className="mt-1 text-[11px] text-[#8E8E93]">
                                {tile.detailText}
                              </p>
                            )}
                          </div>

                          <div className="mt-3.5 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[#2997FF]">
                              <span>{tile.ctaText}</span>
                              <ArrowUpRight
                                aria-hidden="true"
                                className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                              />
                            </span>
                            {tile.onRetry && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  tile.onRetry?.();
                                }}
                                className="text-[11px] font-medium text-[#A1A1A6] underline-offset-2 transition-colors hover:text-[#F5F5F7] hover:underline"
                              >
                                Retry
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Legend & Provisional Momentum Threshold Note */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 text-xs">
          <div
            aria-label="Indicator colour legend"
            className="flex flex-wrap items-center gap-x-6 gap-y-2"
          >
            {(
              [
                { status: 'Green' as const, text: 'Favourable' },
                { status: 'Red' as const, text: 'Unfavourable' },
                { status: 'Amber' as const, text: 'Mixed' },
                { status: 'Grey' as const, text: 'Insufficient evidence' },
              ] as const
            ).map((item) => (
              <span
                key={item.status}
                className="inline-flex items-center gap-2 font-medium"
                style={{ color: STATUS_META[item.status].color }}
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: STATUS_META[item.status].color }}
                />
                <span>{item.text}</span>
              </span>
            ))}
          </div>

          <p className="text-[#8E8E93]">
            Provisional momentum thresholds: ≥10% green · 5%–&lt;10% amber ·
            &lt;5% red · unavailable grey (never treated as unfavourable).
          </p>
        </div>
      </section>
    </div>
  );
}
