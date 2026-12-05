import { SYNTHETIC_SEED_STORE } from '../data/seedData';
import {
  SOURCE_REGISTER,
  SOURCE_REGISTER_DISCLAIMER,
} from '../data/sourceRegister';
import { createDefaultDecisionScaffold } from '../engine/decision';
import type {
  CommercialEvidence,
  DecisionModelState,
  MarketNeed,
  Megatrend,
  PatentDatasetRecord,
  ResearchOpportunity,
  SourceRegisterEntry,
  Subtrend,
  TechnologyCluster,
  TechnologyDomain,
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
