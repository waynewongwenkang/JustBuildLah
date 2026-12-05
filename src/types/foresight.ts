export type ScreenId = 'S01' | 'S02' | 'S03';

export type DiscoveryMethod = 'search' | 'megatrend' | 'domain' | 'cluster' | 'direct';

export type AssessmentDimensionId = 'megatrend' | 'momentum' | 'demand' | 'ip';

export type TargetSectionId =
  | 'megatrend'
  | 'growth'
  | 'commercial'
  | 'megatrend-context'
  | 'technology-landscape'
  | 'patent-growth'
  | 'commercial-evidence'
  | 'opportunity-insights';

export type SourceMode = 'synthetic' | 'imported' | 'live' | 'unavailable';

export type EpistemicCategory =
  | 'synthetic_demo'
  | 'observed_factual'
  | 'commercial_evidence'
  | 'ai_interpretation'
  | 'modelled_projection'
  | 'missing_evidence';

export type AnalyticalStatus = 'Green' | 'Amber' | 'Red' | 'Grey';

export type CompletenessStatus =
  | 'complete'
  | 'potentially_incomplete'
  | 'materially_incomplete';

export type MaturityStage =
  | 'Emerging'
  | 'Accelerating'
  | 'Growth'
  | 'Maturing'
  | 'Insufficient Data';

export type MomentumLabel =
  | 'Favourable'
  | 'Mixed or inconclusive'
  | 'Unfavourable'
  | 'Insufficient evidence';

export interface ProvenanceMetadata {
  sourceId: string;
  sourceMode: SourceMode;
  coverage: string;
  retrievalDate: string;
  evidenceIds: string[];
  epistemicCategory: EpistemicCategory;
}

export interface SourceRegisterEntry {
  sourceId: string;
  name: string;
  role: string;
  plannedIntegrationPhase: 'P05' | 'P06' | 'Reference';
  sourceMode: SourceMode;
  plannedUrl: string;
  isEvidenceForSyntheticClaims: false;
  epistemicNote: string;
}

export interface Megatrend extends ProvenanceMetadata {
  id: string;
  name: string;
  structuralSummary: string;
}

export interface Subtrend extends ProvenanceMetadata {
  id: string;
  megatrendId: string;
  name: string;
}

export interface MarketNeed extends ProvenanceMetadata {
  id: string;
  megatrendId: string;
  subtrendId: string;
  name: string;
  domainId: string;
}

export interface TechnologyDomain extends ProvenanceMetadata {
  id: string;
  name: string;
  megatrendId: string;
  subtrendId: string;
  marketNeedId: string;
  scopeSummary: string;
}

export interface TechnologyCluster extends ProvenanceMetadata {
  id: string;
  domainId: string;
  name: string;
  description: string;
  cpcIpcClassification: string[];
  seededMegatrendStatus: AnalyticalStatus;
  seededDemandStatus: AnalyticalStatus;
  seededIpStatus: AnalyticalStatus;
}

export interface PatentTimeSeriesPoint {
  year: number;
  familyCount: number;
  completeness: CompletenessStatus;
  completenessNote?: string;
}

export interface PatentDatasetRecord extends ProvenanceMetadata {
  clusterId: string;
  dateBasis: 'earliest_priority_year' | 'publication_year';
  sourceDataset: string;
  extractionDate: string;
  coveragePeriod: {
    startYear: number;
    endYear: number;
  };
  cpcIpcClassification: string[];
  series: PatentTimeSeriesPoint[];
  dataLimitations: string[];
}

export type CommercialEvidenceKind = 'Need' | 'Demand' | 'Barrier';

export interface CommercialEvidence extends ProvenanceMetadata {
  id: string;
  clusterId: string;
  kind: CommercialEvidenceKind;
  statement: string;
  implicationNote: string;
  informationGap: string;
}

export interface ResearchOpportunity extends ProvenanceMetadata {
  id: string;
  clusterId: string;
  title: string;
  ipDirection: string;
  technologyCommercialRationale: string;
  competitiveTechnicalLimitations: string[];
  informationGaps: string[];
  recommendedNextInvestigations: string[];
}

export interface EffectiveAnalysisPeriod {
  displayedStartYear: number;
  displayedEndYear: number;
  effectiveStartYear: number | null;
  effectiveEndYear: number | null;
  completeYearCount: number;
  potentiallyIncompleteYears: number[];
  materiallyIncompleteYears: number[];
  excludedYears: number[];
  periodNote: string;
}

export interface EnrichedPatentYearPoint {
  year: number;
  familyCount: number;
  cumulativeCount: number;
  yoyGrowthPct: number | null;
  completeness: CompletenessStatus;
  includedInAnalyticalPeriod: boolean;
  completenessNote?: string;
}

export interface SCurveValidationResult {
  isDefensible: boolean;
  reason: string;
  completePointsEvaluated: number;
  rSquared: number | null;
  estimatedCeilingK: number | null;
  estimatedInflectionYear: number | null;
  epistemicCategory: EpistemicCategory;
}

export interface MomentumAnalysis {
  clusterId: string;
  effectivePeriod: EffectiveAnalysisPeriod;
  enrichedSeries: EnrichedPatentYearPoint[];
  displayedTotalFamilies: number;
  effectiveTotalFamilies: number;
  effectiveCagrPct: number | null;
  recentCagrPct: number | null;
  latestYoyPct: number | null;
  latestCompleteYear: number | null;
  latestCompleteCount: number | null;
  latestCompleteYoyPct: number | null;
  peakDisplayedYear: number | null;
  peakDisplayedCount: number | null;
  status: AnalyticalStatus;
  statusLabel: MomentumLabel;
  maturityStage: MaturityStage;
  summaryText: string;
  epistemicCaveats: string[];
  sCurveValidation: SCurveValidationResult;
}

export interface DecisionCriterion {
  id: AssessmentDimensionId;
  label: string;
  importanceWeight: number; // 0..1 normalized
  technologyPerformanceScore: number | null; // Strictly decoupled from importanceWeight
  rationale: string;
}

export interface SensitivityDelta {
  criterionId: AssessmentDimensionId;
  deltaApplied: number;
  resultingWeightedScore: number;
  rankImpactNote: string;
}

export interface DecisionModelState {
  isEnabled: boolean;
  mode: 'inactive_scaffold' | 'equal_weight' | 'ai_suggested' | 'manual_override';
  modelIdentifier: string;
  criteria: DecisionCriterion[];
  lastComparisonNote: string;
}

export interface InvestigationState {
  currentScreen: ScreenId;
  discoveryMethod: DiscoveryMethod;
  searchQuery: string;
  selectedMegatrendId: string | null;
  selectedMarketNeedId: string | null;
  selectedDomainId: string | null;
  selectedClusterId: string | null;
  startYear: number;
  endYear: number;
  effectiveAnalysisPeriod: EffectiveAnalysisPeriod | null;
  selectedAssessmentDimension: AssessmentDimensionId | null;
  targetSection: TargetSectionId | null;
  selectedOpportunityId: string | null;
  analysisContextVersion: number;
  dataMode: SourceMode;
  optionalDecisionModelState: DecisionModelState;
}
