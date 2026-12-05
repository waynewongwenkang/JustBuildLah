import React, { createContext, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import {
  fetchAllHistoricalPatentActivity,
  fetchCommercialEvidence,
  fetchDomainsAndClusters,
  fetchMegatrendReferenceData,
  fetchResearchOpportunities,
  fetchSourceRegister,
} from '../services/foresightService';
import { computeTechnologyMomentum } from '../engine/analytics';
import {
  createInitialInvestigationState,
  investigationReducer,
  type InvestigationAction,
} from './investigationState';
import type {
  CommercialEvidence,
  InvestigationState,
  MarketNeed,
  Megatrend,
  MomentumAnalysis,
  PatentDatasetRecord,
  ResearchOpportunity,
  SourceRegisterEntry,
  Subtrend,
  TechnologyCluster,
  TechnologyDomain,
} from '../types/foresight';

interface InvestigationContextValue {
  state: InvestigationState;
  dispatch: React.Dispatch<InvestigationAction>;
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
}

const InvestigationContext = createContext<InvestigationContextValue | null>(null);

export function InvestigationProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(
    (s: InvestigationState, a: InvestigationAction) => investigationReducer(s, a),
    undefined,
    () => createInitialInvestigationState()
  );

  const [isLoadingData, setIsLoadingData] = useState(true);
  const [megatrends, setMegatrends] = useState<Megatrend[]>([]);
  const [subtrends, setSubtrends] = useState<Subtrend[]>([]);
  const [marketNeeds, setMarketNeeds] = useState<MarketNeed[]>([]);
  const [domains, setDomains] = useState<TechnologyDomain[]>([]);
  const [clusters, setClusters] = useState<TechnologyCluster[]>([]);
  const [patentDatasets, setPatentDatasets] = useState<Record<string, PatentDatasetRecord>>({});
  const [allCommercialEvidence, setAllCommercialEvidence] = useState<CommercialEvidence[]>([]);
  const [allOpportunities, setAllOpportunities] = useState<ResearchOpportunity[]>([]);
  const [sourceRegister, setSourceRegister] = useState<SourceRegisterEntry[]>([]);
  const [sourceRegisterDisclaimer, setSourceRegisterDisclaimer] = useState('');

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
      setMegatrends(mtPayload.megatrends);
      setSubtrends(mtPayload.subtrends);
      setMarketNeeds(mtPayload.marketNeeds);
      setDomains(dcPayload.domains);
      setClusters(dcPayload.clusters);
      setPatentDatasets(patents);
      setAllCommercialEvidence(evidence);
      setAllOpportunities(opps);
      setSourceRegister(srcPayload.entries);
      setSourceRegisterDisclaimer(srcPayload.disclaimer);
      setIsLoadingData(false);
    }

    void loadInitialAsyncServices();
    return () => {
      mounted = false;
    };
  }, []);

  const momentumByClusterId = useMemo(() => {
    const map: Record<string, MomentumAnalysis> = {};
    for (const cluster of clusters) {
      const ds = patentDatasets[cluster.id];
      if (ds) {
        map[cluster.id] = computeTechnologyMomentum(ds, state.startYear, state.endYear);
      }
    }
    return map;
  }, [clusters, patentDatasets, state.startYear, state.endYear]);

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

  const value: InvestigationContextValue = {
    state,
    dispatch,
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
