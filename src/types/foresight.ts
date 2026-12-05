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

export type SourceMode =
  | 'synthetic'
  | 'live'
  | 'cached_real'
  | 'reference'
  | 'imported'
  | 'unavailable';

export type AppDataMode = 'synthetic' | 'live';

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
  dsCode?: string;
  sourceId: string;
  name: string;
  role: string;
  plannedIntegrationPhase: 'P05' | 'P06' | 'Reference';
  sourceMode: SourceMode;
  plannedUrl: string;
  isEvidenceForSyntheticClaims: false;
  epistemicNote: string;
  integrationMethod?: string;
  connectionStatus?: string;
  retrievalStatus?: string;
  supportedFunctionalities?: string[];
  limitations?: string;
  manualConfigurationRequired?: string;
}

export interface Megatrend extends ProvenanceMetadata {
  id: string;
  name: string;
  originalTerm?: string;
  structuralSummary: string;
  supplementaryNotes?: string;
}

export interface Subtrend extends ProvenanceMetadata {
  id: string;
  megatrendId: string;
  name: string;
  originalTerm?: string;
}

export interface MarketNeed extends ProvenanceMetadata {
  id: string;
  megatrendId: string;
  subtrendId: string;
  name: string;
  domainId: string;
  isAiInferredRelationship?: boolean;
  supportingSources?: GroundedSourceCitation[];
}

export interface TechnologyClassificationMapping {
  domainId: string;
  domainName: string;
  clusterId: string;
  clusterName: string;
  cpcCodes: string[];
  ipcCodes: string[];
  wipoTechnologyField?: string;
  searchKeywords: string[];
  exclusionKeywords: string[];
  classificationReference: string;
  mappingMethodology: string;
  mappingConfidence: 'High' | 'Medium' | 'Low';
  mappingLimitations: string;
}

export interface TechnologyDomain extends ProvenanceMetadata {
  id: string;
  name: string;
  megatrendId: string;
  subtrendId: string;
  marketNeedId: string;
  scopeSummary: string;
  uniqueDomainFamilyTotal?: number | null;
  clusterOverlapDisclosure?: string | null;
  megatrendAlignmentStatus?: AnalyticalStatus;
  megatrendAlignmentRationale?: string;
  megatrendLimitations?: string;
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
  classificationMapping?: TechnologyClassificationMapping;
}

export interface PatentTimeSeriesPoint {
  year: number;
  familyCount: number;
  completeness: CompletenessStatus;
  completenessNote?: string;
}

export interface RepresentativePatentPublication {
  publicationNumber: string;
  familyId: string;
  priorityDate: string;
  countryCode: string;
  title: string;
  assignees: string[];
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
  representativePublications?: RepresentativePatentPublication[];
  datasetFreshness?: string | null;
  bigqueryDryRunBytes?: number | null;
  queryParameters?: Record<string, unknown>;
  overlapDisclosure?: string | null;
  measurementUnit?: 'deduplicated_patent_families' | 'applications' | 'publications' | 'grants';
  unavailableReason?: string | null;
}

export type CommercialEvidenceKind = 'Need' | 'Demand' | 'Barrier';

export type EvidenceDirection = 'supporting' | 'contradictory';

export type EvidenceBasis = 'direct_demand' | 'indirect_proxy' | 'barrier';

export interface GroundedSourceCitation {
  title: string;
  url: string;
  organization?: string;
  publicationDate?: string | null;
}

export interface CommercialEvidence extends ProvenanceMetadata {
  id: string;
  clusterId: string;
  kind: CommercialEvidenceKind;
  statement: string;
  implicationNote: string;
  informationGap: string;
  direction?: EvidenceDirection;
  evidenceBasis?: EvidenceBasis;
  sourceTitle?: string;
  sourceOrganization?: string;
  sourceUrl?: string;
  publicationDate?: string | null;
  evidenceLimitations?: string;
}

export interface GroundingAttribution {
  clusterId: string;
  searchQueries: string[];
  sources: GroundedSourceCitation[];
  renderedSearchEntryPointHtml?: string | null;
  retrievedAt: string;
  cached?: boolean;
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
  emergingProblem?: string;
  potentialCommercialApplications?: string[];
  supportingPatentRefs?: string[];
  contradictoryEvidence?: string[];
  rejectedEvidenceIds?: string[];
  isInsufficientEvidence?: boolean;
  insufficientEvidenceReason?: string;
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
  importanceWeight: number;
  technologyPerformanceScore: number | null;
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

export type ServiceAvailabilityState =
  | 'not_configured'
  | 'checking_connectivity'
  | 'connected'
  | 'retrieving_data'
  | 'live_data_retrieved'
  | 'cached_real_data_available'
  | 'permission_denied'
  | 'api_unavailable'
  | 'retrieval_failed';

export type EvidenceRetrievalStatus =
  | 'idle'
  | 'pending'
  | 'retrieved'
  | 'empty'
  | 'failed';

export interface BigQueryConnectivityReport {
  checkedAt: string;
  projectId: string | null;
  configuredLocation: string;
  tableId: string;
  availabilityState: ServiceAvailabilityState;
  connected: boolean;
  dataRetrieved: boolean;
  connectivityTestPassed?: boolean;
  connectivityTestJobId?: string | null;
  lastSuccessfulRetrievalAt?: string | null;
  lastSuccessfulJobId?: string | null;
  location: string | null;
  lastModifiedIso: string | null;
  numRows: string | null;
  verifiedSchemaFields: string[];
  dryRunBytesProcessed: number | null;
  errorCode: string | number | null;
  errorMessage: string | null;
  manualConfigurationHint: string | null;
}

export interface RuntimeDiagnosticsSnapshot {
  appEnvironment: string;
  bigqueryExecutionProject: string | null;
  bigqueryQueryLocation: string;
  bigqueryDatasetSource: string;
  bigqueryAvailabilityState: ServiceAvailabilityState;
  lastSuccessfulBigQueryRetrievalAt: string | null;
  lastSuccessfulBigQueryJobId: string | null;
  geminiAvailabilityState: ServiceAvailabilityState;
  searchGroundingAvailabilityState: ServiceAvailabilityState;
  cachedRealEntriesCount: number;
  lastSanitizedError: string | null;
  checkedAt: string;
}

export interface Ds01PdfCacheMetadata {
  status: 'cached' | 'unavailable';
  fileName: string;
  sourceUrl: string;
  byteSize: number | null;
  sha256: string | null;
  retrievedAt: string | null;
  fromDiskCache: boolean;
  error?: string | null;
}

export interface WipoImportedDataset {
  fileName: string;
  importedAt: string;
  measurementUnit: 'applications' | 'publications' | 'grants' | 'patent_families' | 'unknown';
  unitWarning: string;
  technologyGranularity: 'broad_field_only' | 'cluster_level' | 'unknown';
  granularityWarning: string;
  detectedColumns: string[];
  coverageYears: number[];
  fields: Array<{
    technologyField: string;
    series: PatentTimeSeriesPoint[];
    totalCount: number;
  }>;
}

export interface ComponentSourceState {
  sourceId: string;
  label: string;
  mode: SourceMode;
  detail: string;
  timestamp: string | null;
  error?: string | null;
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
