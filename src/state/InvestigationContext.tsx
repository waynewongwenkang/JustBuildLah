import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { DS01_MEGATRENDS, DS01_SUBTRENDS } from '../data/referenceTaxonomy';
import { type ParsedSeedStore } from '../data/seedData';
import { computeTechnologyMomentum } from '../engine/analytics';
import {
  deriveCommercialDemandStatus,
  deriveResearchIpPotentialStatus,
} from '../engine/liveAggregation';
import {
  evaluateOpportunitySynthesisGate,
  shouldInvalidateCachesOnReconnect,
} from '../engine/liveOrchestration';
import {
  assessDecision1,
  executeLiveTechnologySearch,
  explainDecision1,
  fetchAllHistoricalPatentActivity,
  fetchCommercialEvidence,
  fetchDomainsAndClusters,
  fetchLiveCommercialEvidence,
  fetchLiveSourcesStatus,
  fetchMegatrendReferenceData,
  fetchResearchOpportunities,
  fetchSourceRegister,
  generateLiveResearchOpportunities,
  refreshDs01PdfCache,
  runBigQueryConnectivityTest,
  uploadWipoFallbackFile,
  type DecisionAssessClientRequest,
  type DecisionExplainClientRequest,
  type LiveSearchResponse,
} from '../services/foresightService';
import {
  applySingleSliderWeight,
  buildEqualWeights,
  deriveAiWeightsFromImportance,
  type DecisionAssessmentPayload,
  type DecisionExplanationResponse,
} from '../shared/decision/decisionCalculations';
import {
  createInitialInvestigationState,
  investigationReducer,
  type InvestigationAction,
} from './investigationState';
import type {
  AnalyticalStatus,
  AppDataMode,
  BigQueryConnectivityReport,
  CommercialEvidence,
  Ds01PdfCacheMetadata,
  EvidenceRetrievalStatus,
  GroundingAttribution,
  InvestigationState,
  MarketNeed,
  Megatrend,
  MomentumAnalysis,
  PatentDatasetRecord,
  ResearchOpportunity,
  RuntimeDiagnosticsSnapshot,
  SourceRegisterEntry,
  Subtrend,
  TechnologyCluster,
  TechnologyDomain,
  WipoImportedDataset,
} from '../types/foresight';

interface InvestigationContextValue {
  state: InvestigationState;
  dispatch: React.Dispatch<InvestigationAction>;
  isLiveMode: boolean;
  setDataMode: (mode: AppDataMode) => void;
  resetInvestigation: () => void;
  isLoadingData: boolean;
  megatrends: Megatrend[];
  subtrends: Subtrend[];
  marketNeeds: MarketNeed[];
  domains: TechnologyDomain[];
  clusters: TechnologyCluster[];
  patentDatasets: Record<string, PatentDatasetRecord>;
  allCommercialEvidence: CommercialEvidence[];
  allOpportunities: ResearchOpportunity[];
  sourceRegister: SourceRegisterEntry[];
  sourceRegisterDisclaimer: string;
  activeCluster: TechnologyCluster | null;
  activeDomain: TechnologyDomain | null;
  activeMegatrend: Megatrend | null;
  isMegatrendUserSelected: boolean;
  activeSubtrend: Subtrend | null;
  activeMarketNeed: MarketNeed | null;
  activeMomentum: MomentumAnalysis | null;
  activeCommercialEvidence: CommercialEvidence[];
  activeOpportunities: ResearchOpportunity[];
  momentumByClusterId: Record<string, MomentumAnalysis>;
  demandStatusByClusterId: Record<string, AnalyticalStatus>;
  ipStatusByClusterId: Record<string, AnalyticalStatus>;
  // P05 Live Intelligence state & actions
  liveSearchMeta: {
    activeQuery: string | null;
    isSearching: boolean;
    error: string | null;
    cached: boolean;
    retrievedAt: string | null;
    diagnostics: LiveSearchResponse['diagnostics'] | null;
  };
  liveEvidenceLoadingByCluster: Record<string, boolean>;
  liveEvidenceStatusByCluster: Record<string, EvidenceRetrievalStatus>;
  liveEvidenceErrorByCluster: Record<string, string | null>;
  liveAttributionByCluster: Record<string, GroundingAttribution>;
  liveOpportunitiesLoadingByCluster: Record<string, boolean>;
  liveOpportunitiesErrorByCluster: Record<string, string | null>;
  bigqueryReport: BigQueryConnectivityReport | null;
  runtimeDiagnostics: RuntimeDiagnosticsSnapshot | null;
  geminiConfigured: boolean | null;
  wipoImported: WipoImportedDataset | null;
  ds01PdfCache: Ds01PdfCacheMetadata | null;
  isRefreshingDs01Cache: boolean;
  isTestingBigQuery: boolean;
  runLiveSearch: (query: string, forceRefresh?: boolean) => Promise<void>;
  loadLiveCommercialEvidence: (clusterId: string, forceRefresh?: boolean) => Promise<void>;
  loadLiveOpportunities: (clusterId: string, forceRefresh?: boolean) => Promise<void>;
  refreshLiveSourcesStatus: (probe?: boolean) => Promise<void>;
  testBigQueryConnection: () => Promise<BigQueryConnectivityReport>;
  importWipoFallback: (file: File) => Promise<WipoImportedDataset>;
  refreshDs01Cache: () => Promise<Ds01PdfCacheMetadata>;
  // P06 Optional Experimental F07 — Gemini Decision 1 state & actions
  decisionAssessment: DecisionAssessmentPayload | null;
  decisionUnavailableError: string | null;
  decisionLoading: boolean;
  decisionWeightMode: 'ai_suggested' | 'equal_weight' | 'manual_override';
  decisionWeightsById: Record<string, number>;
  decisionExplanation: DecisionExplanationResponse | null;
  decisionExplanationLoading: boolean;
  runDecisionAssessment: (params: DecisionAssessClientRequest) => Promise<void>;
  updateDecisionWeightSlider: (criterionId: string, nextWeightFraction: number) => void;
  resetDecisionWeightsToAi: () => void;
  applyEqualDecisionWeights: () => void;
  requestDecisionExplanation: (params: DecisionExplainClientRequest) => Promise<void>;
}

const InvestigationContext = createContext<InvestigationContextValue | null>(null);

export function InvestigationProvider({ children }: { children: React.ReactNode }) {
  // Synthetic store loaded once via P00 async services
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [synthMegatrends, setSynthMegatrends] = useState<Megatrend[]>([]);
  const [synthSubtrends, setSynthSubtrends] = useState<Subtrend[]>([]);
  const [synthMarketNeeds, setSynthMarketNeeds] = useState<MarketNeed[]>([]);
  const [synthDomains, setSynthDomains] = useState<TechnologyDomain[]>([]);
  const [synthClusters, setSynthClusters] = useState<TechnologyCluster[]>([]);
  const [synthPatentDatasets, setSynthPatentDatasets] = useState<
    Record<string, PatentDatasetRecord>
  >({});
  const [synthCommercialEvidence, setSynthCommercialEvidence] = useState<
    CommercialEvidence[]
  >([]);
  const [synthOpportunities, setSynthOpportunities] = useState<
    ResearchOpportunity[]
  >([]);
  const [sourceRegister, setSourceRegister] = useState<SourceRegisterEntry[]>([]);
  const [sourceRegisterDisclaimer, setSourceRegisterDisclaimer] = useState('');

  // P05 Live Intelligence state
  const [liveResult, setLiveResult] = useState<LiveSearchResponse | null>(null);
  const [isLiveSearching, setIsLiveSearching] = useState(false);
  const [liveSearchError, setLiveSearchError] = useState<string | null>(null);

  const [liveEvidenceByCluster, setLiveEvidenceByCluster] = useState<
    Record<string, CommercialEvidence[]>
  >({});
  const [liveAttributionByCluster, setLiveAttributionByCluster] = useState<
    Record<string, GroundingAttribution>
  >({});
  const [liveEvidenceLoadingByCluster, setLiveEvidenceLoadingByCluster] = useState<
    Record<string, boolean>
  >({});
  const [liveEvidenceStatusByCluster, setLiveEvidenceStatusByCluster] = useState<
    Record<string, EvidenceRetrievalStatus>
  >({});
  const [liveEvidenceErrorByCluster, setLiveEvidenceErrorByCluster] = useState<
    Record<string, string | null>
  >({});

  const [liveOpportunitiesByCluster, setLiveOpportunitiesByCluster] = useState<
    Record<string, ResearchOpportunity[]>
  >({});
  const [liveOpportunitiesLoadingByCluster, setLiveOpportunitiesLoadingByCluster] =
    useState<Record<string, boolean>>({});
  const [liveOpportunitiesErrorByCluster, setLiveOpportunitiesErrorByCluster] =
    useState<Record<string, string | null>>({});

  const [bigqueryReport, setBigqueryReport] =
    useState<BigQueryConnectivityReport | null>(null);
  const [runtimeDiagnostics, setRuntimeDiagnostics] =
    useState<RuntimeDiagnosticsSnapshot | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [wipoImported, setWipoImported] = useState<WipoImportedDataset | null>(null);
  const [ds01PdfCache, setDs01PdfCache] = useState<Ds01PdfCacheMetadata | null>(null);
  const [isRefreshingDs01Cache, setIsRefreshingDs01Cache] = useState(false);
  const [isTestingBigQuery, setIsTestingBigQuery] = useState(false);

  // P06 Optional Experimental F07 — Gemini Decision 1 state
  const [decisionAssessment, setDecisionAssessment] =
    useState<DecisionAssessmentPayload | null>(null);
  const [decisionUnavailableError, setDecisionUnavailableError] =
    useState<string | null>(null);
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionWeightMode, setDecisionWeightMode] = useState<
    'ai_suggested' | 'equal_weight' | 'manual_override'
  >('ai_suggested');
  const [decisionWeightsById, setDecisionWeightsById] = useState<
    Record<string, number>
  >({});
  const [decisionExplanation, setDecisionExplanation] =
    useState<DecisionExplanationResponse | null>(null);
  const [decisionExplanationLoading, setDecisionExplanationLoading] =
    useState(false);

  const searchAbortRef = useRef<AbortController | null>(null);
  const decisionAbortRef = useRef<AbortController | null>(null);
  const decisionExplainAbortRef = useRef<AbortController | null>(null);
  const evidenceAbortRef = useRef<Record<string, AbortController>>({});
  const evidencePromiseRef = useRef<
    Record<string, Promise<CommercialEvidence[]> | undefined>
  >({});
  const oppsAbortRef = useRef<Record<string, AbortController>>({});
  const oppsPromiseRef = useRef<
    Record<string, Promise<ResearchOpportunity[]> | undefined>
  >({});
  const prefetchRunIdRef = useRef(0);
  const hasAutoLoadedInitialLiveRef = useRef(false);

  // Dynamic store ref so reducer always inspects active mode's store
  const activeStoreRef = useRef<ParsedSeedStore>({
    megatrends: [],
    subtrends: [],
    marketNeeds: [],
    domains: [],
    clusters: [],
    patentDatasets: {},
    commercialEvidence: [],
    researchOpportunities: [],
  });

  const [state, dispatch] = useReducer(
    (s: InvestigationState, a: InvestigationAction) =>
      investigationReducer(s, a, activeStoreRef.current),
    undefined,
    () => createInitialInvestigationState()
  );

  const isLiveMode = state.dataMode === 'live';

  // Load synthetic seed store on mount (preserves P00-P04 instantly)
  useEffect(() => {
    let mounted = true;
    async function loadInitialAsyncServices() {
      setIsLoadingData(true);
      const [mtPayload, dcPayload, patents, evidence, opps, srcPayload] =
        await Promise.all([
          fetchMegatrendReferenceData(),
          fetchDomainsAndClusters(),
          fetchAllHistoricalPatentActivity(),
          fetchCommercialEvidence(),
          fetchResearchOpportunities(),
          fetchSourceRegister(),
        ]);

      if (!mounted) return;
      setSynthMegatrends(mtPayload.megatrends);
      setSynthSubtrends(mtPayload.subtrends);
      setSynthMarketNeeds(mtPayload.marketNeeds);
      setSynthDomains(dcPayload.domains);
      setSynthClusters(dcPayload.clusters);
      setSynthPatentDatasets(patents);
      setSynthCommercialEvidence(evidence);
      setSynthOpportunities(opps);
      setSourceRegister(srcPayload.entries);
      setSourceRegisterDisclaimer(srcPayload.disclaimer);
      setIsLoadingData(false);
    }

    void loadInitialAsyncServices();
    return () => {
      mounted = false;
    };
  }, []);

  const refreshLiveSourcesStatus = useCallback(async (probe = false) => {
    try {
      const status = await fetchLiveSourcesStatus(probe);
      setSourceRegister(status.entries);
      setBigqueryReport(status.bigqueryReport);
      if (status.runtimeDiagnostics) {
        setRuntimeDiagnostics(status.runtimeDiagnostics);
      }
      setGeminiConfigured(status.geminiConfigured);
      setWipoImported(status.wipoImported);
      setDs01PdfCache(status.ds01PdfCache ?? null);
    } catch {
      // Keep existing source register entries if server endpoint unavailable
    }
  }, []);

  // Probe live source status once on mount (lightweight, non-blocking)
  useEffect(() => {
    void refreshLiveSourcesStatus(false);
  }, [refreshLiveSourcesStatus]);

  // Select active datasets according to Synthetic vs. Live mode
  const megatrends = useMemo(
    () => (isLiveMode ? liveResult?.megatrends ?? DS01_MEGATRENDS : synthMegatrends),
    [isLiveMode, liveResult, synthMegatrends]
  );
  const subtrends = useMemo(
    () => (isLiveMode ? liveResult?.subtrends ?? DS01_SUBTRENDS : synthSubtrends),
    [isLiveMode, liveResult, synthSubtrends]
  );
  const marketNeeds = useMemo(
    () => (isLiveMode ? liveResult?.marketNeeds ?? [] : synthMarketNeeds),
    [isLiveMode, liveResult, synthMarketNeeds]
  );
  const domains = useMemo(
    () => (isLiveMode ? liveResult?.domains ?? [] : synthDomains),
    [isLiveMode, liveResult, synthDomains]
  );
  const clusters = useMemo(
    () => (isLiveMode ? liveResult?.clusters ?? [] : synthClusters),
    [isLiveMode, liveResult, synthClusters]
  );
  const patentDatasets = useMemo(
    () => (isLiveMode ? liveResult?.patentDatasets ?? {} : synthPatentDatasets),
    [isLiveMode, liveResult, synthPatentDatasets]
  );
  const allCommercialEvidence = useMemo(() => {
    if (!isLiveMode) return synthCommercialEvidence;
    return Object.values(liveEvidenceByCluster).flat();
  }, [isLiveMode, liveEvidenceByCluster, synthCommercialEvidence]);

  const allOpportunities = useMemo(() => {
    if (!isLiveMode) return synthOpportunities;
    return Object.values(liveOpportunitiesByCluster).flat();
  }, [isLiveMode, liveOpportunitiesByCluster, synthOpportunities]);

  // Keep reducer store ref synchronized with active data mode
  activeStoreRef.current = {
    megatrends,
    subtrends,
    marketNeeds,
    domains,
    clusters,
    patentDatasets,
    commercialEvidence: allCommercialEvidence,
    researchOpportunities: allOpportunities,
  };

  const momentumByClusterId = useMemo(() => {
    const map: Record<string, MomentumAnalysis> = {};
    for (const cluster of clusters) {
      const ds = patentDatasets[cluster.id];
      if (ds) {
        map[cluster.id] = computeTechnologyMomentum(
          ds,
          state.startYear,
          state.endYear
        );
      }
    }
    return map;
  }, [clusters, patentDatasets, state.startYear, state.endYear]);

  const demandStatusByClusterId = useMemo(() => {
    const map: Record<string, AnalyticalStatus> = {};
    for (const cluster of clusters) {
      if (!isLiveMode) {
        map[cluster.id] = cluster.seededDemandStatus;
      } else {
        const ev = liveEvidenceByCluster[cluster.id] ?? [];
        map[cluster.id] = deriveCommercialDemandStatus(ev);
      }
    }
    return map;
  }, [clusters, isLiveMode, liveEvidenceByCluster]);

  const ipStatusByClusterId = useMemo(() => {
    const map: Record<string, AnalyticalStatus> = {};
    for (const cluster of clusters) {
      if (!isLiveMode) {
        map[cluster.id] = cluster.seededIpStatus;
      } else {
        const ev = liveEvidenceByCluster[cluster.id] ?? [];
        const opps = liveOpportunitiesByCluster[cluster.id] ?? [];
        map[cluster.id] = deriveResearchIpPotentialStatus(opps, ev);
      }
    }
    return map;
  }, [clusters, isLiveMode, liveEvidenceByCluster, liveOpportunitiesByCluster]);

  const activeCluster = useMemo(
    () => clusters.find((c) => c.id === state.selectedClusterId) ?? null,
    [clusters, state.selectedClusterId]
  );

  const activeDomain = useMemo(() => {
    if (activeCluster) {
      return domains.find((d) => d.id === activeCluster.domainId) ?? null;
    }
    return domains.find((d) => d.id === state.selectedDomainId) ?? null;
  }, [activeCluster, domains, state.selectedDomainId]);

  const activeMegatrend = useMemo(() => {
    const mtId = activeDomain?.megatrendId ?? state.selectedMegatrendId;
    return megatrends.find((m) => m.id === mtId) ?? null;
  }, [activeDomain, megatrends, state.selectedMegatrendId]);

  const activeSubtrend = useMemo(() => {
    if (!activeDomain) return null;
    return subtrends.find((s) => s.id === activeDomain.subtrendId) ?? null;
  }, [activeDomain, subtrends]);

  const activeMarketNeed = useMemo(() => {
    const mnId = activeDomain?.marketNeedId ?? state.selectedMarketNeedId;
    return marketNeeds.find((n) => n.id === mnId) ?? null;
  }, [activeDomain, marketNeeds, state.selectedMarketNeedId]);

  const activeMomentum = useMemo(() => {
    if (!activeCluster) return null;
    return momentumByClusterId[activeCluster.id] ?? null;
  }, [activeCluster, momentumByClusterId]);

  const activeCommercialEvidence = useMemo(() => {
    if (!activeCluster) return [];
    return allCommercialEvidence.filter((e) => e.clusterId === activeCluster.id);
  }, [activeCluster, allCommercialEvidence]);

  const activeOpportunities = useMemo(() => {
    if (!activeCluster) return [];
    return allOpportunities.filter((o) => o.clusterId === activeCluster.id);
  }, [activeCluster, allOpportunities]);

  const isMegatrendUserSelected = Boolean(
    state.selectedMegatrendId &&
      activeMegatrend &&
      state.selectedMegatrendId === activeMegatrend.id
  );

  const abortAllClusterRequests = useCallback(() => {
    prefetchRunIdRef.current += 1;
    for (const ctrl of Object.values(evidenceAbortRef.current)) {
      ctrl.abort();
    }
    for (const ctrl of Object.values(oppsAbortRef.current)) {
      ctrl.abort();
    }
    evidenceAbortRef.current = {};
    oppsAbortRef.current = {};
    evidencePromiseRef.current = {};
    oppsPromiseRef.current = {};
  }, []);

  /**
   * Background S01 auto-prefetcher: hydrates DS07 (Commercial Demand) and
   * DS08/DS09 (Research & IP Potential) for every visible Live cluster using
   * Promise.allSettled with bounded concurrency (max 2 clusters concurrently).
   */
  const prefetchClustersForLiveResult = useCallback(
    async (
      resp: LiveSearchResponse,
      forceRefresh: boolean,
      runId: number,
      yearRange?: { startYear: number; endYear: number }
    ) => {
      const targetClusters = resp.clusters;
      if (targetClusters.length === 0) return;

      const activeStartYear = yearRange?.startYear ?? state.startYear;
      const activeEndYear = yearRange?.endYear ?? state.endYear;

      // Immediately reflect quiet in-flight status on every S01 cluster card
      setLiveEvidenceLoadingByCluster((prev) => {
        const next = { ...prev };
        for (const c of targetClusters) next[c.id] = true;
        return next;
      });
      setLiveEvidenceStatusByCluster((prev) => {
        const next = { ...prev };
        for (const c of targetClusters) next[c.id] = 'pending';
        return next;
      });
      setLiveOpportunitiesLoadingByCluster((prev) => {
        const next = { ...prev };
        for (const c of targetClusters) next[c.id] = true;
        return next;
      });

      const MAX_CONCURRENCY = 2;
      let cursor = 0;

      const processCluster = async (cluster: TechnologyCluster) => {
        if (prefetchRunIdRef.current !== runId) return;
        const domain = resp.domains.find((d) => d.id === cluster.domainId);
        if (!domain) return;

        const dedupedCpcCodes = Array.from(new Set(cluster.cpcIpcClassification));

        // Step 1: Retrieve & cache DS07 Commercial Evidence
        const evController = new AbortController();
        evidenceAbortRef.current[cluster.id] = evController;

        const evPromise = (async (): Promise<CommercialEvidence[]> => {
          try {
            const evResp = await fetchLiveCommercialEvidence(
              {
                clusterId: cluster.id,
                clusterName: cluster.name,
                domainName: domain.name,
                cpcCodes: dedupedCpcCodes,
                startYear: activeStartYear,
                endYear: activeEndYear,
                forceRefresh,
              },
              evController.signal
            );
            if (evController.signal.aborted || prefetchRunIdRef.current !== runId) {
              return [];
            }
            setLiveEvidenceByCluster((prev) => ({
              ...prev,
              [cluster.id]: evResp.evidence,
            }));
            setLiveAttributionByCluster((prev) => ({
              ...prev,
              [cluster.id]: evResp.attribution,
            }));
            setLiveEvidenceStatusByCluster((prev) => ({
              ...prev,
              [cluster.id]: evResp.evidence.length > 0 ? 'retrieved' : 'empty',
            }));
            setLiveEvidenceLoadingByCluster((prev) => ({
              ...prev,
              [cluster.id]: false,
            }));
            return evResp.evidence;
          } catch (err: unknown) {
            if (
              (err as { name?: string })?.name === 'AbortError' ||
              prefetchRunIdRef.current !== runId
            ) {
              return [];
            }
            const message = err instanceof Error ? err.message : String(err);
            setLiveEvidenceErrorByCluster((prev) => ({
              ...prev,
              [cluster.id]: message,
            }));
            setLiveEvidenceStatusByCluster((prev) => ({
              ...prev,
              [cluster.id]: 'failed',
            }));
            setLiveEvidenceLoadingByCluster((prev) => ({
              ...prev,
              [cluster.id]: false,
            }));
            return [];
          } finally {
            delete evidencePromiseRef.current[cluster.id];
          }
        })();

        evidencePromiseRef.current[cluster.id] = evPromise;
        const clusterEvidence = await evPromise;
        if (evController.signal.aborted || prefetchRunIdRef.current !== runId) return;

        // Step 2: Synthesise & cache DS08/DS09 Research & IP Potential using retrieved evidence
        const oppController = new AbortController();
        oppsAbortRef.current[cluster.id] = oppController;

        const mt =
          resp.megatrends.find((m) => m.id === domain.megatrendId)?.name ?? 'Unavailable';
        const mn =
          resp.marketNeeds.find((n) => n.id === domain.marketNeedId)?.name ?? 'Unavailable';

        const oppPromise = (async (): Promise<ResearchOpportunity[]> => {
          try {
            const oppResp = await generateLiveResearchOpportunities(
              {
                clusterId: cluster.id,
                clusterName: cluster.name,
                domainName: domain.name,
                megatrendName: mt,
                marketNeedName: mn,
                cpcCodes: dedupedCpcCodes,
                startYear: activeStartYear,
                endYear: activeEndYear,
                patentDataset: resp.patentDatasets[cluster.id] ?? null,
                commercialEvidence: clusterEvidence,
                forceRefresh,
              },
              oppController.signal
            );
            if (oppController.signal.aborted || prefetchRunIdRef.current !== runId) {
              return [];
            }
            setLiveOpportunitiesByCluster((prev) => ({
              ...prev,
              [cluster.id]: oppResp.opportunities,
            }));
            setLiveOpportunitiesLoadingByCluster((prev) => ({
              ...prev,
              [cluster.id]: false,
            }));
            return oppResp.opportunities;
          } catch (err: unknown) {
            if (
              (err as { name?: string })?.name === 'AbortError' ||
              prefetchRunIdRef.current !== runId
            ) {
              return [];
            }
            const message = err instanceof Error ? err.message : String(err);
            setLiveOpportunitiesErrorByCluster((prev) => ({
              ...prev,
              [cluster.id]: message,
            }));
            setLiveOpportunitiesLoadingByCluster((prev) => ({
              ...prev,
              [cluster.id]: false,
            }));
            return [];
          } finally {
            delete oppsPromiseRef.current[cluster.id];
          }
        })();

        oppsPromiseRef.current[cluster.id] = oppPromise;
        await oppPromise;
      };

      const workerCount = Math.min(MAX_CONCURRENCY, targetClusters.length);
      const workers = Array.from({ length: workerCount }, async () => {
        while (cursor < targetClusters.length && prefetchRunIdRef.current === runId) {
          const nextCluster = targetClusters[cursor++];
          await processCluster(nextCluster);
        }
      });

      await Promise.allSettled(workers);
      if (prefetchRunIdRef.current === runId) {
        void refreshLiveSourcesStatus(false);
      }
    },
    [state.startYear, state.endYear, refreshLiveSourcesStatus]
  );

  /**
   * P05.2 + P05.3 + P05.4: Explicit live technology search action.
   * Aborts stale requests, invalidates previous domain results cleanly,
   * and triggers parallel background prefetch of DS07 & DS08/DS09 for every displayed cluster.
   */
  const runLiveSearch = useCallback(
    async (
      rawQuery: string,
      forceRefresh = false,
      yearRangeOverride?: { startYear: number; endYear: number }
    ) => {
      const trimmed = rawQuery.trim();
      if (!trimmed) return;

      const activeStartYear = yearRangeOverride?.startYear ?? state.startYear;
      const activeEndYear = yearRangeOverride?.endYear ?? state.endYear;

      searchAbortRef.current?.abort();
      abortAllClusterRequests();
      const runId = prefetchRunIdRef.current;
      const controller = new AbortController();
      searchAbortRef.current = controller;

      // Invalidate stale domain results immediately
      setLiveResult(null);
      setLiveSearchError(null);
      setLiveEvidenceByCluster({});
      setLiveEvidenceStatusByCluster({});
      setLiveEvidenceLoadingByCluster({});
      setLiveAttributionByCluster({});
      setLiveEvidenceErrorByCluster({});
      setLiveOpportunitiesByCluster({});
      setLiveOpportunitiesLoadingByCluster({});
      setLiveOpportunitiesErrorByCluster({});
      setIsLiveSearching(true);

      dispatch({ type: 'SET_SEARCH_QUERY', query: trimmed });

      try {
        const resp = await executeLiveTechnologySearch(
          {
            query: trimmed,
            startYear: activeStartYear,
            endYear: activeEndYear,
            forceRefresh,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;

        setLiveResult(resp);
        if (resp.diagnostics.bigqueryReport) {
          setBigqueryReport(resp.diagnostics.bigqueryReport);
        }
        setIsLiveSearching(false);
        void refreshLiveSourcesStatus(false);
        // Immediately auto-prefetch DS07 & DS08/DS09 for all displayed clusters
        void prefetchClustersForLiveResult(resp, forceRefresh, runId, {
          startYear: activeStartYear,
          endYear: activeEndYear,
        });
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const message = err instanceof Error ? err.message : String(err);
        setLiveSearchError(message);
        setIsLiveSearching(false);
      }
    },
    [
      state.startYear,
      state.endYear,
      abortAllClusterRequests,
      refreshLiveSourcesStatus,
      prefetchClustersForLiveResult,
    ]
  );

  // Auto-load initial live domain/clusters + cached DS07/DS08/DS09 prefetch on initial mount in Live mode
  useEffect(() => {
    if (!isLiveMode || hasAutoLoadedInitialLiveRef.current) return;
    hasAutoLoadedInitialLiveRef.current = true;
    if (!liveResult && !isLiveSearching && !liveSearchError) {
      const initialQuery = state.searchQuery.trim() || 'Water treatment';
      void runLiveSearch(initialQuery, false);
    }
  }, [
    isLiveMode,
    liveResult,
    isLiveSearching,
    liveSearchError,
    state.searchQuery,
    runLiveSearch,
  ]);

  const resetInvestigation = useCallback(() => {
    searchAbortRef.current?.abort();
    abortAllClusterRequests();
    dispatch({ type: 'RESET_FILTERS' });
    if (state.dataMode === 'live') {
      void runLiveSearch('Water treatment', false, { startYear: 2011, endYear: 2025 });
    }
  }, [abortAllClusterRequests, state.dataMode, runLiveSearch]);

  const setDataMode = useCallback(
    (mode: AppDataMode) => {
      searchAbortRef.current?.abort();
      if (mode === 'synthetic') {
        abortAllClusterRequests();
      }
      dispatch({ type: 'SET_DATA_MODE', mode });
      if (mode === 'live') {
        void refreshLiveSourcesStatus(false);
        if (!liveResult && !isLiveSearching) {
          const initialQuery = state.searchQuery.trim() || 'Water treatment';
          void runLiveSearch(initialQuery, false);
        }
      }
    },
    [
      abortAllClusterRequests,
      refreshLiveSourcesStatus,
      liveResult,
      isLiveSearching,
      state.searchQuery,
      runLiveSearch,
    ]
  );

  /**
   * P05.5 + P05R3: Retrieves DS07 Google Search grounded commercial evidence for a cluster.
   * Tracks explicit pending/retrieved/empty/failed status and shares in-flight Promise
   * so DS09 never executes prematurely while commercial evidence is still loading.
   */
  const loadLiveCommercialEvidence = useCallback(
    async (clusterId: string, forceRefresh = false): Promise<CommercialEvidence[]> => {
      const cluster = liveResult?.clusters.find((c) => c.id === clusterId);
      const domain = cluster
        ? liveResult?.domains.find((d) => d.id === cluster.domainId)
        : null;
      if (!cluster || !domain) return [];

      if (!forceRefresh && liveEvidenceByCluster[clusterId]?.length) {
        return liveEvidenceByCluster[clusterId];
      }

      if (!forceRefresh && evidencePromiseRef.current[clusterId]) {
        return evidencePromiseRef.current[clusterId];
      }

      evidenceAbortRef.current[clusterId]?.abort();
      const controller = new AbortController();
      evidenceAbortRef.current[clusterId] = controller;

      setLiveEvidenceLoadingByCluster((prev) => ({ ...prev, [clusterId]: true }));
      setLiveEvidenceStatusByCluster((prev) => ({ ...prev, [clusterId]: 'pending' }));
      setLiveEvidenceErrorByCluster((prev) => ({ ...prev, [clusterId]: null }));

      const promise = (async (): Promise<CommercialEvidence[]> => {
        try {
          const resp = await fetchLiveCommercialEvidence(
            {
              clusterId: cluster.id,
              clusterName: cluster.name,
              domainName: domain.name,
              cpcCodes: Array.from(new Set(cluster.cpcIpcClassification)),
              startYear: state.startYear,
              endYear: state.endYear,
              forceRefresh,
            },
            controller.signal
          );
          if (controller.signal.aborted) return [];

          setLiveEvidenceByCluster((prev) => ({
            ...prev,
            [clusterId]: resp.evidence,
          }));
          setLiveAttributionByCluster((prev) => ({
            ...prev,
            [clusterId]: resp.attribution,
          }));
          setLiveEvidenceStatusByCluster((prev) => ({
            ...prev,
            [clusterId]: resp.evidence.length > 0 ? 'retrieved' : 'empty',
          }));
          setLiveEvidenceLoadingByCluster((prev) => ({ ...prev, [clusterId]: false }));
          void refreshLiveSourcesStatus(false);
          return resp.evidence;
        } catch (err: unknown) {
          if ((err as { name?: string })?.name === 'AbortError') return [];
          const message = err instanceof Error ? err.message : String(err);
          setLiveEvidenceErrorByCluster((prev) => ({ ...prev, [clusterId]: message }));
          setLiveEvidenceStatusByCluster((prev) => ({ ...prev, [clusterId]: 'failed' }));
          setLiveEvidenceLoadingByCluster((prev) => ({ ...prev, [clusterId]: false }));
          return [];
        } finally {
          delete evidencePromiseRef.current[clusterId];
        }
      })();

      evidencePromiseRef.current[clusterId] = promise;
      return promise;
    },
    [
      liveResult,
      liveEvidenceByCluster,
      state.startYear,
      state.endYear,
      refreshLiveSourcesStatus,
    ]
  );

  /**
   * P05.6 + P05R3: Generates DS09 research opportunity hypotheses from actual retrieved evidence & patent metrics.
   * Explicitly waits for any in-flight DS07 commercial evidence retrieval before running synthesis
   * and shares in-flight DS09 Promises across S01 and S03.
   */
  const loadLiveOpportunities = useCallback(
    async (clusterId: string, forceRefresh = false) => {
      const cluster = liveResult?.clusters.find((c) => c.id === clusterId);
      const domain = cluster
        ? liveResult?.domains.find((d) => d.id === cluster.domainId)
        : null;
      if (!cluster || !domain) return;

      if (!forceRefresh && liveOpportunitiesByCluster[clusterId]?.length) {
        return;
      }

      if (!forceRefresh && oppsPromiseRef.current[clusterId]) {
        await oppsPromiseRef.current[clusterId];
        return;
      }

      oppsAbortRef.current[clusterId]?.abort();
      const controller = new AbortController();
      oppsAbortRef.current[clusterId] = controller;

      setLiveOpportunitiesLoadingByCluster((prev) => ({ ...prev, [clusterId]: true }));
      setLiveOpportunitiesErrorByCluster((prev) => ({ ...prev, [clusterId]: null }));

      const runPromise = (async (): Promise<ResearchOpportunity[]> => {
        try {
          // P05R3 Section 6: Never run DS09 prematurely while commercial evidence is pending
          let clusterEvidence = liveEvidenceByCluster[clusterId] ?? [];
          const currentStatus = liveEvidenceStatusByCluster[clusterId] ?? 'idle';

          if (evidencePromiseRef.current[clusterId]) {
            clusterEvidence = await evidencePromiseRef.current[clusterId];
            if (controller.signal.aborted) return [];
          } else if (
            clusterEvidence.length === 0 &&
            currentStatus === 'idle' &&
            !liveEvidenceErrorByCluster[clusterId]
          ) {
            clusterEvidence = await loadLiveCommercialEvidence(clusterId, false);
            if (controller.signal.aborted) return [];
          }

          const mt =
            liveResult?.megatrends.find((m) => m.id === domain.megatrendId)?.name ??
            'Unavailable';
          const mn =
            liveResult?.marketNeeds.find((n) => n.id === domain.marketNeedId)?.name ??
            'Unavailable';

          const resp = await generateLiveResearchOpportunities(
            {
              clusterId: cluster.id,
              clusterName: cluster.name,
              domainName: domain.name,
              megatrendName: mt,
              marketNeedName: mn,
              cpcCodes: Array.from(new Set(cluster.cpcIpcClassification)),
              startYear: state.startYear,
              endYear: state.endYear,
              patentDataset: liveResult?.patentDatasets[cluster.id] ?? null,
              commercialEvidence: clusterEvidence,
              forceRefresh,
            },
            controller.signal
          );
          if (controller.signal.aborted) return [];

          setLiveOpportunitiesByCluster((prev) => ({
            ...prev,
            [clusterId]: resp.opportunities,
          }));
          setLiveOpportunitiesLoadingByCluster((prev) => ({
            ...prev,
            [clusterId]: false,
          }));
          void refreshLiveSourcesStatus(false);
          return resp.opportunities;
        } catch (err: unknown) {
          if ((err as { name?: string })?.name === 'AbortError') return [];
          const message = err instanceof Error ? err.message : String(err);
          setLiveOpportunitiesErrorByCluster((prev) => ({
            ...prev,
            [clusterId]: message,
          }));
          setLiveOpportunitiesLoadingByCluster((prev) => ({
            ...prev,
            [clusterId]: false,
          }));
          return [];
        } finally {
          delete oppsPromiseRef.current[clusterId];
        }
      })();

      oppsPromiseRef.current[clusterId] = runPromise;
      await runPromise;
    },
    [
      liveResult,
      liveEvidenceByCluster,
      liveEvidenceStatusByCluster,
      liveEvidenceErrorByCluster,
      liveOpportunitiesByCluster,
      loadLiveCommercialEvidence,
      state.startYear,
      state.endYear,
      refreshLiveSourcesStatus,
    ]
  );

  // Auto-trigger DS07 when entering S02 in Live Mode
  useEffect(() => {
    if (!isLiveMode || state.currentScreen !== 'S02' || !activeCluster) return;
    if (
      !liveEvidenceByCluster[activeCluster.id] &&
      !liveEvidenceLoadingByCluster[activeCluster.id] &&
      !liveEvidenceErrorByCluster[activeCluster.id]
    ) {
      void loadLiveCommercialEvidence(activeCluster.id, false);
    }
  }, [
    isLiveMode,
    state.currentScreen,
    activeCluster,
    liveEvidenceByCluster,
    liveEvidenceLoadingByCluster,
    liveEvidenceErrorByCluster,
    loadLiveCommercialEvidence,
  ]);

  // Auto-trigger DS09 (after DS07 settles) when entering S03 in Live Mode
  useEffect(() => {
    if (!isLiveMode || state.currentScreen !== 'S03' || !activeCluster) return;
    const evStatus = liveEvidenceStatusByCluster[activeCluster.id] ?? 'idle';
    const gate = evaluateOpportunitySynthesisGate({
      evidenceStatus: evStatus,
      evidenceCount: liveEvidenceByCluster[activeCluster.id]?.length ?? 0,
      patentDataset: patentDatasets[activeCluster.id] ?? null,
    });
    if (gate.reason === 'blocked_evidence_pending') {
      // Wait for active DS07 commercial evidence retrieval to complete before running DS09
      return;
    }
    if (
      !liveOpportunitiesByCluster[activeCluster.id] &&
      !liveOpportunitiesLoadingByCluster[activeCluster.id] &&
      !liveOpportunitiesErrorByCluster[activeCluster.id]
    ) {
      void loadLiveOpportunities(activeCluster.id, false);
    }
  }, [
    isLiveMode,
    state.currentScreen,
    activeCluster,
    patentDatasets,
    liveEvidenceByCluster,
    liveEvidenceStatusByCluster,
    liveOpportunitiesByCluster,
    liveOpportunitiesLoadingByCluster,
    liveOpportunitiesErrorByCluster,
    loadLiveOpportunities,
  ]);

  const testBigQueryConnection = useCallback(async () => {
    setIsTestingBigQuery(true);
    const prevConnected = bigqueryReport?.connected ?? false;
    try {
      const report = await runBigQueryConnectivityTest();
      setBigqueryReport(report);
      await refreshLiveSourcesStatus(false);

      // P05R3 Section 6: If BigQuery recovered, invalidate stale cached assessments & recalculate
      if (
        report.cacheInvalidated ||
        shouldInvalidateCachesOnReconnect(prevConnected, report.connected)
      ) {
        setLiveOpportunitiesByCluster({});
        setLiveOpportunitiesErrorByCluster({});
        if (isLiveMode && liveResult?.query) {
          void runLiveSearch(liveResult.query, true);
        }
      }
      return report;
    } finally {
      setIsTestingBigQuery(false);
    }
  }, [
    bigqueryReport?.connected,
    isLiveMode,
    liveResult?.query,
    refreshLiveSourcesStatus,
    runLiveSearch,
  ]);

  const importWipoFallback = useCallback(
    async (file: File) => {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const contentBase64 = btoa(binary);
      const { dataset } = await uploadWipoFallbackFile({
        fileName: file.name,
        contentBase64,
      });
      setWipoImported(dataset);
      await refreshLiveSourcesStatus(false);
      return dataset;
    },
    [refreshLiveSourcesStatus]
  );

  const refreshDs01Cache = useCallback(async () => {
    setIsRefreshingDs01Cache(true);
    try {
      const meta = await refreshDs01PdfCache();
      setDs01PdfCache(meta);
      await refreshLiveSourcesStatus(false);
      return meta;
    } finally {
      setIsRefreshingDs01Cache(false);
    }
  }, [refreshLiveSourcesStatus]);

  // P06 Auto-Invalidation: clear Decision 1 assessment cleanly whenever domain, cluster, dataMode, or period changes
  useEffect(() => {
    decisionAbortRef.current?.abort();
    decisionExplainAbortRef.current?.abort();
    setDecisionAssessment(null);
    setDecisionUnavailableError(null);
    setDecisionLoading(false);
    setDecisionWeightMode('ai_suggested');
    setDecisionWeightsById({});
    setDecisionExplanation(null);
    setDecisionExplanationLoading(false);
  }, [
    state.selectedDomainId,
    state.selectedClusterId,
    state.dataMode,
    state.startYear,
    state.endYear,
  ]);

  const runDecisionAssessment = useCallback(
    async (params: DecisionAssessClientRequest) => {
      decisionAbortRef.current?.abort();
      decisionExplainAbortRef.current?.abort();
      const controller = new AbortController();
      decisionAbortRef.current = controller;

      setDecisionLoading(true);
      setDecisionUnavailableError(null);
      setDecisionExplanation(null);
      setDecisionExplanationLoading(false);

      try {
        const resp = await assessDecision1(params, controller.signal);
        if (controller.signal.aborted) return;

        if (!resp.available) {
          setDecisionAssessment(null);
          setDecisionWeightsById({});
          setDecisionUnavailableError(
            resp.error || 'Gemini Decision 1 assessment is currently unavailable.'
          );
          dispatch({ type: 'RESET_DECISION_MODEL' });
          return;
        }

        const aiWeights = deriveAiWeightsFromImportance(resp.importanceAssessments);
        setDecisionAssessment(resp);
        setDecisionWeightsById(aiWeights);
        setDecisionWeightMode('ai_suggested');
        setDecisionUnavailableError(null);
        dispatch({
          type: 'SET_DECISION_MODEL_MODE',
          mode: 'ai_suggested',
          lastComparisonNote: `Calibrated Gemini Decision 1 assessment active for ${resp.clusterName} (${resp.opportunityAssessments.length} opportunities, 0 output tokens).`,
        });
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const message = err instanceof Error ? err.message : String(err);
        setDecisionAssessment(null);
        setDecisionWeightsById({});
        setDecisionUnavailableError(message);
        dispatch({ type: 'RESET_DECISION_MODEL' });
      } finally {
        if (!controller.signal.aborted) {
          setDecisionLoading(false);
        }
      }
    },
    []
  );

  const updateDecisionWeightSlider = useCallback(
    (criterionId: string, nextWeightFraction: number) => {
      if (!decisionAssessment) return;
      const criteriaIds = decisionAssessment.criteria.map((c) => c.id);
      setDecisionWeightsById((prev) =>
        applySingleSliderWeight(prev, criterionId, nextWeightFraction, criteriaIds)
      );
      setDecisionWeightMode('manual_override');
      setDecisionExplanation(null);
      dispatch({
        type: 'SET_DECISION_MODEL_MODE',
        mode: 'manual_override',
        lastComparisonNote: `Manual criterion weights active for ${decisionAssessment.clusterName} (compared against equal-weight 1/N baseline).`,
      });
    },
    [decisionAssessment]
  );

  const resetDecisionWeightsToAi = useCallback(() => {
    if (!decisionAssessment) return;
    const aiWeights = deriveAiWeightsFromImportance(
      decisionAssessment.importanceAssessments
    );
    setDecisionWeightsById(aiWeights);
    setDecisionWeightMode('ai_suggested');
    setDecisionExplanation(null);
    dispatch({
      type: 'SET_DECISION_MODEL_MODE',
      mode: 'ai_suggested',
      lastComparisonNote: `AI importance-derived weights restored for ${decisionAssessment.clusterName}.`,
    });
  }, [decisionAssessment]);

  const applyEqualDecisionWeights = useCallback(() => {
    if (!decisionAssessment) return;
    const criteriaIds = decisionAssessment.criteria.map((c) => c.id);
    setDecisionWeightsById(buildEqualWeights(criteriaIds));
    setDecisionWeightMode('equal_weight');
    setDecisionExplanation(null);
    dispatch({
      type: 'SET_DECISION_MODEL_MODE',
      mode: 'equal_weight',
      lastComparisonNote: `Equal-weight baseline (1/${criteriaIds.length} per criterion) applied for ${decisionAssessment.clusterName}.`,
    });
  }, [decisionAssessment]);

  const requestDecisionExplanation = useCallback(
    async (params: DecisionExplainClientRequest) => {
      decisionExplainAbortRef.current?.abort();
      const controller = new AbortController();
      decisionExplainAbortRef.current = controller;

      setDecisionExplanationLoading(true);
      try {
        const resp = await explainDecision1(params, controller.signal);
        if (controller.signal.aborted) return;
        setDecisionExplanation(resp);
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setDecisionExplanation({
          available: false,
          model: 'gemini-4-hydrogen',
          label:
            'AI-Generated Interpretation (Generative Gemini) — separate from Decision 1 probabilities',
          error: err instanceof Error ? err.message : String(err),
        });
      } finally {
        if (!controller.signal.aborted) {
          setDecisionExplanationLoading(false);
        }
      }
    },
    []
  );

  const value: InvestigationContextValue = {
    state,
    dispatch,
    isLiveMode,
    setDataMode,
    resetInvestigation,
    isLoadingData,
    megatrends,
    subtrends,
    marketNeeds,
    domains,
    clusters,
    patentDatasets,
    allCommercialEvidence,
    allOpportunities,
    sourceRegister,
    sourceRegisterDisclaimer,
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
    demandStatusByClusterId,
    ipStatusByClusterId,
    liveSearchMeta: {
      activeQuery: liveResult?.query ?? null,
      isSearching: isLiveSearching,
      error: liveSearchError,
      cached: Boolean(liveResult?.cached),
      retrievedAt: liveResult?.retrievedAt ?? null,
      diagnostics: liveResult?.diagnostics ?? null,
    },
    liveEvidenceLoadingByCluster,
    liveEvidenceStatusByCluster,
    liveEvidenceErrorByCluster,
    liveAttributionByCluster,
    liveOpportunitiesLoadingByCluster,
    liveOpportunitiesErrorByCluster,
    bigqueryReport,
    runtimeDiagnostics,
    geminiConfigured,
    wipoImported,
    ds01PdfCache,
    isRefreshingDs01Cache,
    isTestingBigQuery,
    runLiveSearch,
    loadLiveCommercialEvidence: async (clusterId: string, forceRefresh = false) => {
      await loadLiveCommercialEvidence(clusterId, forceRefresh);
    },
    loadLiveOpportunities,
    refreshLiveSourcesStatus,
    testBigQueryConnection,
    importWipoFallback,
    refreshDs01Cache,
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
  };

  return (
    <InvestigationContext.Provider value={value}>
      {children}
    </InvestigationContext.Provider>
  );
}

export function useInvestigation(): InvestigationContextValue {
  const ctx = useContext(InvestigationContext);
  if (!ctx) {
    throw new Error('useInvestigation must be used inside InvestigationProvider');
  }
  return ctx;
}
