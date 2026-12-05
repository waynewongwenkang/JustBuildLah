import { SYNTHETIC_SEED_STORE, type ParsedSeedStore } from '../data/seedData';
import { computeEffectiveAnalysisPeriod } from '../engine/analytics';
import { createDefaultDecisionScaffold } from '../engine/decision';
import { searchTechnologyClusters } from '../engine/search';
import type {
  AppDataMode,
  AssessmentDimensionId,
  DiscoveryMethod,
  EffectiveAnalysisPeriod,
  InvestigationState,
  ScreenId,
  TargetSectionId,
} from '../types/foresight';

export const DIMENSION_TARGET_MAP: Record<
  AssessmentDimensionId,
  { screen: ScreenId; section: TargetSectionId }
> = {
  megatrend: { screen: 'S02', section: 'megatrend' },
  momentum: { screen: 'S02', section: 'growth' },
  demand: { screen: 'S02', section: 'commercial' },
  ip: { screen: 'S03', section: 'opportunity-insights' },
};

export function resolveSectionDomId(
  section: TargetSectionId | null
): string | null {
  if (!section) return null;
  switch (section) {
    case 'megatrend':
    case 'megatrend-context':
      return 'megatrend';
    case 'technology-landscape':
      return 'technology-landscape';
    case 'growth':
    case 'patent-growth':
      return 'growth';
    case 'commercial':
    case 'commercial-evidence':
      return 'commercial';
    case 'opportunity-insights':
      return 'opportunity-insights';
    default:
      return null;
  }
}

function resolveEffectivePeriodForCluster(
  store: ParsedSeedStore,
  clusterId: string | null,
  startYear: number,
  endYear: number
): EffectiveAnalysisPeriod | null {
  if (!clusterId) return null;
  const dataset = store.patentDatasets[clusterId];
  if (!dataset) return null;
  return computeEffectiveAnalysisPeriod(dataset.series, startYear, endYear);
}

export function createInitialInvestigationState(
  store: ParsedSeedStore = SYNTHETIC_SEED_STORE
): InvestigationState {
  const startYear = 2011;
  const endYear = 2025;

  return {
    currentScreen: 'S01',
    discoveryMethod: 'search',
    searchQuery: '',
    selectedMegatrendId: null,
    selectedMarketNeedId: null,
    selectedDomainId: null,
    selectedClusterId: null,
    startYear,
    endYear,
    effectiveAnalysisPeriod: resolveEffectivePeriodForCluster(
      store,
      null,
      startYear,
      endYear
    ),
    selectedAssessmentDimension: null,
    targetSection: null,
    selectedOpportunityId: null,
    analysisContextVersion: 1,
    dataMode: 'live',
    optionalDecisionModelState: createDefaultDecisionScaffold(),
  };
}

export type InvestigationAction =
  | {
      type: 'SET_SCREEN';
      screen: ScreenId;
      targetSection?: TargetSectionId | null;
    }
  | { type: 'SET_DATA_MODE'; mode: AppDataMode }
  | { type: 'SET_SEARCH_QUERY'; query: string }
  | { type: 'SELECT_MEGATREND'; megatrendId: string | null }
  | { type: 'SELECT_MARKET_NEED'; marketNeedId: string | null }
  | { type: 'SELECT_DOMAIN'; domainId: string | null }
  | {
      type: 'SELECT_CLUSTER';
      clusterId: string | null;
      discoveryMethod?: DiscoveryMethod;
    }
  | {
      type: 'NAVIGATE_FROM_TILE';
      domainId: string;
      clusterId: string;
      dimension: AssessmentDimensionId;
    }
  | { type: 'SET_YEAR_RANGE'; startYear: number; endYear: number }
  | {
      type: 'NAVIGATE_FROM_DIMENSION';
      dimension: AssessmentDimensionId;
    }
  | { type: 'SELECT_OPPORTUNITY'; opportunityId: string | null }
  | { type: 'CLEAR_TARGET_SECTION' }
  | {
      type: 'SET_DECISION_MODEL_MODE';
      mode: 'equal_weight' | 'ai_suggested' | 'manual_override';
      lastComparisonNote?: string;
    }
  | { type: 'RESET_DECISION_MODEL' }
  | { type: 'RESET_FILTERS' };

export function investigationReducer(
  state: InvestigationState,
  action: InvestigationAction,
  store: ParsedSeedStore = SYNTHETIC_SEED_STORE
): InvestigationState {
  switch (action.type) {
    case 'SET_DATA_MODE': {
      if (state.dataMode === action.mode) return state;
      return {
        ...state,
        dataMode: action.mode,
        currentScreen: 'S01',
        selectedMegatrendId: null,
        selectedMarketNeedId: null,
        selectedDomainId: null,
        selectedClusterId: null,
        selectedOpportunityId: null,
        selectedAssessmentDimension: null,
        targetSection: null,
        effectiveAnalysisPeriod: null,
        optionalDecisionModelState: createDefaultDecisionScaffold(),
        analysisContextVersion: state.analysisContextVersion + 1,
      };
    }

    case 'SET_SCREEN': {
      return {
        ...state,
        currentScreen: action.screen,
        targetSection:
          action.targetSection !== undefined
            ? action.targetSection
            : state.targetSection,
      };
    }

    case 'SET_SEARCH_QUERY': {
      const nextQuery = action.query;
      const trimmed = nextQuery.trim();

      // In live mode, changing the search text clears stale live cluster and filter selections immediately
      if (state.dataMode === 'live') {
        const queryChanged = trimmed.toLowerCase() !== state.searchQuery.trim().toLowerCase();
        return {
          ...state,
          searchQuery: nextQuery,
          discoveryMethod: trimmed ? 'search' : state.discoveryMethod,
          selectedMegatrendId: queryChanged ? null : state.selectedMegatrendId,
          selectedMarketNeedId: queryChanged ? null : state.selectedMarketNeedId,
          selectedDomainId: queryChanged ? null : state.selectedDomainId,
          selectedClusterId: queryChanged ? null : state.selectedClusterId,
          selectedOpportunityId: queryChanged ? null : state.selectedOpportunityId,
          selectedAssessmentDimension: queryChanged ? null : state.selectedAssessmentDimension,
          targetSection: queryChanged ? null : state.targetSection,
          effectiveAnalysisPeriod: queryChanged ? null : state.effectiveAnalysisPeriod,
          optionalDecisionModelState: queryChanged
            ? createDefaultDecisionScaffold()
            : state.optionalDecisionModelState,
          analysisContextVersion: queryChanged
            ? state.analysisContextVersion + 1
            : state.analysisContextVersion,
        };
      }

      let nextMegatrendId = state.selectedMegatrendId;
      let nextMarketNeedId = state.selectedMarketNeedId;

      if (trimmed) {
        const filteredMatches = searchTechnologyClusters({
          query: nextQuery,
          selectedMegatrendId: nextMegatrendId,
          selectedMarketNeedId: nextMarketNeedId,
          domains: store.domains,
          clusters: store.clusters,
          megatrends: store.megatrends,
          marketNeeds: store.marketNeeds,
        });

        if (
          filteredMatches.length === 0 &&
          (nextMegatrendId !== null || nextMarketNeedId !== null)
        ) {
          const globalMatches = searchTechnologyClusters({
            query: nextQuery,
            selectedMegatrendId: null,
            selectedMarketNeedId: null,
            domains: store.domains,
            clusters: store.clusters,
            megatrends: store.megatrends,
            marketNeeds: store.marketNeeds,
          });
          if (globalMatches.length > 0) {
            nextMegatrendId = null;
            nextMarketNeedId = null;
          }
        }
      }

      const activeMatches = searchTechnologyClusters({
        query: nextQuery,
        selectedMegatrendId: nextMegatrendId,
        selectedMarketNeedId: nextMarketNeedId,
        domains: store.domains,
        clusters: store.clusters,
        megatrends: store.megatrends,
        marketNeeds: store.marketNeeds,
      });

      const matchedClusterIds = new Set(activeMatches.map((m) => m.cluster.id));
      const matchedDomainIds = new Set(activeMatches.map((m) => m.domain.id));

      const clusterStillValid =
        !trimmed ||
        !state.selectedClusterId ||
        matchedClusterIds.has(state.selectedClusterId);
      const domainStillValid =
        !trimmed ||
        !state.selectedDomainId ||
        matchedDomainIds.has(state.selectedDomainId);

      const nextClusterId = clusterStillValid ? state.selectedClusterId : null;
      const nextDomainId = domainStillValid ? state.selectedDomainId : null;
      const clearedSelection =
        nextClusterId !== state.selectedClusterId ||
        nextDomainId !== state.selectedDomainId ||
        nextMegatrendId !== state.selectedMegatrendId ||
        nextMarketNeedId !== state.selectedMarketNeedId;

      return {
        ...state,
        searchQuery: nextQuery,
        discoveryMethod: trimmed ? 'search' : state.discoveryMethod,
        selectedMegatrendId: nextMegatrendId,
        selectedMarketNeedId: nextMarketNeedId,
        selectedDomainId: nextDomainId,
        selectedClusterId: nextClusterId,
        selectedOpportunityId: clusterStillValid
          ? state.selectedOpportunityId
          : null,
        selectedAssessmentDimension: clusterStillValid
          ? state.selectedAssessmentDimension
          : null,
        targetSection: clusterStillValid ? state.targetSection : null,
        effectiveAnalysisPeriod: clusterStillValid
          ? state.effectiveAnalysisPeriod
          : null,
        optionalDecisionModelState:
          clusterStillValid && domainStillValid
            ? state.optionalDecisionModelState
            : createDefaultDecisionScaffold(),
        analysisContextVersion: clearedSelection
          ? state.analysisContextVersion + 1
          : state.analysisContextVersion,
      };
    }

    case 'SELECT_MEGATREND': {
      const nextMegatrendId = action.megatrendId;
      if (nextMegatrendId === state.selectedMegatrendId) {
        return state;
      }

      const currentNeed = store.marketNeeds.find(
        (n) => n.id === state.selectedMarketNeedId
      );
      const nextMarketNeedId =
        nextMegatrendId === null ||
        (currentNeed && currentNeed.megatrendId === nextMegatrendId)
          ? state.selectedMarketNeedId
          : null;

      const currentDomain = store.domains.find(
        (d) => d.id === state.selectedDomainId
      );
      const domainCompatible =
        nextMegatrendId === null ||
        (currentDomain && currentDomain.megatrendId === nextMegatrendId);
      const nextDomainId = domainCompatible ? state.selectedDomainId : null;

      const currentCluster = store.clusters.find(
        (c) => c.id === state.selectedClusterId
      );
      const clusterDomain = currentCluster
        ? store.domains.find((d) => d.id === currentCluster.domainId)
        : null;
      const clusterCompatible =
        nextMegatrendId === null ||
        (clusterDomain && clusterDomain.megatrendId === nextMegatrendId);
      const nextClusterId = clusterCompatible ? state.selectedClusterId : null;

      const nextOpportunityId =
        nextClusterId === state.selectedClusterId
          ? state.selectedOpportunityId
          : null;

      return {
        ...state,
        discoveryMethod: 'megatrend',
        selectedMegatrendId: nextMegatrendId,
        selectedMarketNeedId: nextMarketNeedId,
        selectedDomainId: nextDomainId,
        selectedClusterId: nextClusterId,
        selectedOpportunityId: nextOpportunityId,
        effectiveAnalysisPeriod: resolveEffectivePeriodForCluster(
          store,
          nextClusterId,
          state.startYear,
          state.endYear
        ),
        optionalDecisionModelState:
          nextDomainId !== state.selectedDomainId ||
          nextClusterId !== state.selectedClusterId
            ? createDefaultDecisionScaffold()
            : state.optionalDecisionModelState,
        analysisContextVersion: state.analysisContextVersion + 1,
      };
    }

    case 'SELECT_MARKET_NEED': {
      const nextNeedId = action.marketNeedId;
      if (nextNeedId === state.selectedMarketNeedId) {
        return state;
      }
      const needObj = nextNeedId
        ? store.marketNeeds.find((n) => n.id === nextNeedId) ?? null
        : null;

      const nextMegatrendId = needObj
        ? needObj.megatrendId
        : state.selectedMegatrendId;

      const currentCluster = store.clusters.find(
        (c) => c.id === state.selectedClusterId
      );
      const clusterCompatible =
        !needObj || currentCluster?.domainId === needObj.domainId;
      const nextClusterId = clusterCompatible ? state.selectedClusterId : null;
      const nextDomainId =
        !needObj
          ? state.selectedDomainId
          : state.selectedDomainId === needObj.domainId
            ? state.selectedDomainId
            : null;

      return {
        ...state,
        discoveryMethod: 'megatrend',
        selectedMegatrendId: nextMegatrendId,
        selectedMarketNeedId: nextNeedId,
        selectedDomainId: nextDomainId,
        selectedClusterId: nextClusterId,
        selectedOpportunityId:
          nextClusterId === state.selectedClusterId
            ? state.selectedOpportunityId
            : null,
        effectiveAnalysisPeriod: resolveEffectivePeriodForCluster(
          store,
          nextClusterId,
          state.startYear,
          state.endYear
        ),
        optionalDecisionModelState:
          nextDomainId !== state.selectedDomainId ||
          nextClusterId !== state.selectedClusterId
            ? createDefaultDecisionScaffold()
            : state.optionalDecisionModelState,
        analysisContextVersion: state.analysisContextVersion + 1,
      };
    }

    case 'SELECT_DOMAIN': {
      const nextDomainId = action.domainId;
      if (nextDomainId === state.selectedDomainId) {
        return state;
      }

      const domainObj = nextDomainId
        ? store.domains.find((d) => d.id === nextDomainId) ?? null
        : null;

      const nextMegatrendId = domainObj
        ? domainObj.megatrendId
        : state.selectedMegatrendId;
      const nextMarketNeedId = domainObj ? domainObj.marketNeedId : null;

      const currentCluster = store.clusters.find(
        (c) => c.id === state.selectedClusterId
      );
      const clusterCompatible =
        nextDomainId === null
          ? domainObj === null &&
            (!nextMegatrendId ||
              store.domains.find((d) => d.id === currentCluster?.domainId)
                ?.megatrendId === nextMegatrendId)
          : currentCluster?.domainId === nextDomainId;

      const nextClusterId = clusterCompatible ? state.selectedClusterId : null;
      const nextOpportunityId =
        nextClusterId === state.selectedClusterId
          ? state.selectedOpportunityId
          : null;

      return {
        ...state,
        discoveryMethod: 'domain',
        selectedMegatrendId: nextMegatrendId,
        selectedMarketNeedId: nextMarketNeedId,
        selectedDomainId: nextDomainId,
        selectedClusterId: nextClusterId,
        selectedOpportunityId: nextOpportunityId,
        effectiveAnalysisPeriod: resolveEffectivePeriodForCluster(
          store,
          nextClusterId,
          state.startYear,
          state.endYear
        ),
        optionalDecisionModelState: createDefaultDecisionScaffold(),
        analysisContextVersion: state.analysisContextVersion + 1,
      };
    }

    case 'SELECT_CLUSTER': {
      const nextClusterId = action.clusterId;
      const clusterObj = nextClusterId
        ? store.clusters.find((c) => c.id === nextClusterId) ?? null
        : null;
      const parentDomain = clusterObj
        ? store.domains.find((d) => d.id === clusterObj.domainId) ?? null
        : null;

      const currentOpp = store.researchOpportunities.find(
        (o) => o.id === state.selectedOpportunityId
      );
      const nextOpportunityId =
        clusterObj && currentOpp && currentOpp.clusterId === clusterObj.id
          ? state.selectedOpportunityId
          : null;

      const nextMegatrendId =
        state.selectedMegatrendId &&
        parentDomain &&
        state.selectedMegatrendId !== parentDomain.megatrendId
          ? null
          : state.selectedMegatrendId;

      const nextMarketNeedId =
        state.selectedMarketNeedId &&
        parentDomain &&
        state.selectedMarketNeedId !== parentDomain.marketNeedId
          ? null
          : state.selectedMarketNeedId;

      const resolvedDomainId = parentDomain ? parentDomain.id : state.selectedDomainId;
      const resolvedClusterId = clusterObj ? clusterObj.id : null;
      const contextChanged =
        resolvedDomainId !== state.selectedDomainId ||
        resolvedClusterId !== state.selectedClusterId;

      return {
        ...state,
        discoveryMethod: action.discoveryMethod ?? 'cluster',
        selectedMegatrendId: nextMegatrendId,
        selectedMarketNeedId: nextMarketNeedId,
        selectedDomainId: resolvedDomainId,
        selectedClusterId: resolvedClusterId,
        selectedOpportunityId: nextOpportunityId,
        effectiveAnalysisPeriod: resolveEffectivePeriodForCluster(
          store,
          resolvedClusterId,
          state.startYear,
          state.endYear
        ),
        optionalDecisionModelState: contextChanged
          ? createDefaultDecisionScaffold()
          : state.optionalDecisionModelState,
        analysisContextVersion: state.analysisContextVersion + 1,
      };
    }

    case 'NAVIGATE_FROM_TILE': {
      const target = DIMENSION_TARGET_MAP[action.dimension];
      const clusterObj =
        store.clusters.find((c) => c.id === action.clusterId) ?? null;
      const parentDomain =
        store.domains.find((d) => d.id === action.domainId) ??
        (clusterObj
          ? store.domains.find((d) => d.id === clusterObj.domainId) ?? null
          : null);

      const currentOpp = store.researchOpportunities.find(
        (o) => o.id === state.selectedOpportunityId
      );
      const nextOpportunityId =
        clusterObj && currentOpp && currentOpp.clusterId === clusterObj.id
          ? state.selectedOpportunityId
          : null;

      const nextMegatrendId =
        state.selectedMegatrendId &&
        parentDomain &&
        state.selectedMegatrendId !== parentDomain.megatrendId
          ? null
          : state.selectedMegatrendId;

      const nextMarketNeedId =
        state.selectedMarketNeedId &&
        parentDomain &&
        state.selectedMarketNeedId !== parentDomain.marketNeedId
          ? null
          : state.selectedMarketNeedId;

      const resolvedDomainId = parentDomain ? parentDomain.id : action.domainId;
      const resolvedClusterId = clusterObj ? clusterObj.id : action.clusterId;
      const contextChanged =
        resolvedDomainId !== state.selectedDomainId ||
        resolvedClusterId !== state.selectedClusterId;

      return {
        ...state,
        currentScreen: target.screen,
        selectedDomainId: resolvedDomainId,
        selectedClusterId: resolvedClusterId,
        selectedMegatrendId: nextMegatrendId,
        selectedMarketNeedId: nextMarketNeedId,
        selectedAssessmentDimension: action.dimension,
        targetSection: target.section,
        selectedOpportunityId: nextOpportunityId,
        effectiveAnalysisPeriod: resolveEffectivePeriodForCluster(
          store,
          resolvedClusterId,
          state.startYear,
          state.endYear
        ),
        optionalDecisionModelState: contextChanged
          ? createDefaultDecisionScaffold()
          : state.optionalDecisionModelState,
        analysisContextVersion: state.analysisContextVersion + 1,
      };
    }

    case 'SET_YEAR_RANGE': {
      if (
        !Number.isFinite(action.startYear) ||
        !Number.isFinite(action.endYear) ||
        action.startYear > action.endYear
      ) {
        return state;
      }

      const clampedStart = Math.max(
        2011,
        Math.min(2025, Math.trunc(action.startYear))
      );
      const clampedEnd = Math.max(
        clampedStart,
        Math.min(2025, Math.trunc(action.endYear))
      );

      return {
        ...state,
        startYear: clampedStart,
        endYear: clampedEnd,
        selectedOpportunityId: null,
        effectiveAnalysisPeriod: resolveEffectivePeriodForCluster(
          store,
          state.selectedClusterId,
          clampedStart,
          clampedEnd
        ),
        optionalDecisionModelState: createDefaultDecisionScaffold(),
        analysisContextVersion: state.analysisContextVersion + 1,
      };
    }

    case 'NAVIGATE_FROM_DIMENSION': {
      const target = DIMENSION_TARGET_MAP[action.dimension];
      return {
        ...state,
        currentScreen: target.screen,
        selectedAssessmentDimension: action.dimension,
        targetSection: target.section,
      };
    }

    case 'SELECT_OPPORTUNITY': {
      return {
        ...state,
        selectedOpportunityId: action.opportunityId,
      };
    }

    case 'CLEAR_TARGET_SECTION': {
      return {
        ...state,
        targetSection: null,
      };
    }

    case 'SET_DECISION_MODEL_MODE': {
      return {
        ...state,
        optionalDecisionModelState: {
          ...state.optionalDecisionModelState,
          isEnabled: true,
          mode: action.mode,
          modelIdentifier: 'gemini-decision-1',
          lastComparisonNote:
            action.lastComparisonNote ??
            state.optionalDecisionModelState.lastComparisonNote,
        },
      };
    }

    case 'RESET_DECISION_MODEL': {
      return {
        ...state,
        optionalDecisionModelState: createDefaultDecisionScaffold(),
      };
    }

    case 'RESET_FILTERS': {
      const fresh = createInitialInvestigationState(store);
      return {
        ...fresh,
        dataMode: state.dataMode,
        currentScreen: 'S01',
        analysisContextVersion: state.analysisContextVersion + 1,
      };
    }

    default:
      return state;
  }
}
