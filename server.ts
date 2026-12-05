import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  getCachedBigQueryReport,
  probeBigQueryConnectivity,
  queryClusterPatentsFromBigQuery,
} from './server/bigqueryService';
import { buildLiveCacheKey, liveResponseCache } from './server/cache';
import {
  buildDecisionCacheKey,
  generateDecisionInterpretationNote,
  resolveDecisionCriteria,
  runDecision1Assessment,
  type DecisionAssessRequestInput,
} from './server/decisionService';
import {
  DS01_PDF_CACHE_PATH,
  DS01_PDF_FILE_NAME,
  ensureDs01PdfCached,
  warmDs01PdfCache,
} from './server/ds01PdfCache';
import {
  interpretTechnologySearchQuery,
  isGeminiConfigured,
  mapDomainMegatrendsLive,
  retrieveGroundedCommercialEvidence,
  synthesizeLiveResearchOpportunities,
} from './server/geminiService';
import { BIGQUERY_PATENTS_TABLE } from './server/patentQuery';
import {
  resolveServerRuntimeConfig,
  sanitizeErrorMessage,
  SERVICE_AVAILABILITY_LABELS,
} from './server/serviceDiagnostics';
import { DS01_MEGATRENDS, DS01_SUBTRENDS } from './src/data/referenceTaxonomy';
import { SOURCE_REGISTER } from './src/data/sourceRegister';
import { computeTechnologyMomentum } from './src/engine/analytics';
import { shouldInvalidateCachesOnReconnect } from './src/engine/liveOrchestration';
import { parseWipoDatasetBuffer } from './src/engine/wipoImport';
import type {
  BigQueryConnectivityReport,
  CommercialEvidence,
  GroundingAttribution,
  MarketNeed,
  PatentDatasetRecord,
  RepresentativePatentPublication,
  ResearchOpportunity,
  RuntimeDiagnosticsSnapshot,
  ServiceAvailabilityState,
  SourceRegisterEntry,
  TechnologyCluster,
  TechnologyDomain,
  WipoImportedDataset,
} from './src/types/foresight';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const runtimeConfig = resolveServerRuntimeConfig();
const PORT = runtimeConfig.port;
const isProduction = runtimeConfig.isProductionRuntime;

// Track runtime retrieval outcomes honestly for the Source Register & Diagnostics endpoints
let hasRetrievedBigQueryData = false;
let hasRetrievedGeminiSearch = false;
let hasRetrievedGeminiSynthesis = false;
let lastSanitizedServerError: string | null = null;
let uploadedWipoFallback: WipoImportedDataset | null = null;

function buildRuntimeDiagnostics(
  bqReport: BigQueryConnectivityReport | null
): RuntimeDiagnosticsSnapshot {
  const geminiReady = isGeminiConfigured();
  const cachedCount = liveResponseCache.size();

  const bqState: ServiceAvailabilityState = bqReport
    ? bqReport.availabilityState
    : 'not_configured';

  const geminiState: ServiceAvailabilityState = !geminiReady
    ? 'not_configured'
    : hasRetrievedGeminiSynthesis
      ? 'live_data_retrieved'
      : 'connected';

  const groundingState: ServiceAvailabilityState = !geminiReady
    ? 'not_configured'
    : hasRetrievedGeminiSearch
      ? 'live_data_retrieved'
      : 'connected';

  return {
    appEnvironment: runtimeConfig.appEnvironment,
    bigqueryExecutionProject: bqReport?.projectId ?? runtimeConfig.bigqueryProjectId,
    bigqueryQueryLocation: bqReport?.configuredLocation ?? runtimeConfig.bigqueryLocation,
    bigqueryDatasetSource: BIGQUERY_PATENTS_TABLE,
    bigqueryAvailabilityState: bqState,
    lastSuccessfulBigQueryRetrievalAt: bqReport?.lastSuccessfulRetrievalAt ?? null,
    lastSuccessfulBigQueryJobId: bqReport?.lastSuccessfulJobId ?? null,
    geminiAvailabilityState: geminiState,
    searchGroundingAvailabilityState: groundingState,
    cachedRealEntriesCount: cachedCount,
    lastSanitizedError: sanitizeErrorMessage(
      bqReport?.errorMessage ?? lastSanitizedServerError
    ),
    checkedAt: new Date().toISOString(),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    const bqReport = getCachedBigQueryReport();
    res.json({
      ok: true,
      runtime: isProduction ? 'cloud-run-express' : 'express-tsx',
      appEnvironment: runtimeConfig.appEnvironment,
      dataMode: runtimeConfig.defaultDataMode,
      geminiConfigured: isGeminiConfigured(),
      cacheEntries: liveResponseCache.size(),
      runtimeDiagnostics: buildRuntimeDiagnostics(bqReport),
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * GET /api/sources/status
   * Returns honest connection status & actual retrieval status for DS01–DS09.
   */
  app.get('/api/sources/status', async (req, res) => {
    const forceProbe = req.query.probe === 'true';
    const bqReport =
      forceProbe || !getCachedBigQueryReport()
        ? await probeBigQueryConnectivity(forceProbe)
        : getCachedBigQueryReport()!;

    const geminiReady = isGeminiConfigured();
    const ds01PdfCache = await ensureDs01PdfCached(false);

    const entries: SourceRegisterEntry[] = SOURCE_REGISTER.map((entry) => {
      if (entry.sourceId === 'SRC-BQ-PATENTS') {
        const stateLabel =
          SERVICE_AVAILABILITY_LABELS[bqReport.availabilityState] ?? 'Unavailable';
        return {
          ...entry,
          sourceMode: bqReport.connected ? 'live' : 'unavailable',
          connectionStatus: bqReport.connected
            ? `${stateLabel} (${bqReport.projectId ?? runtimeConfig.bigqueryProjectId} · ${bqReport.configuredLocation})`
            : `${stateLabel} (${bqReport.errorCode ?? 'ERROR'})`,
          retrievalStatus: hasRetrievedBigQueryData
            ? `Actual patent families retrieved${bqReport.lastSuccessfulJobId ? ` (Job ${bqReport.lastSuccessfulJobId})` : ''}`
            : bqReport.connected
              ? `Connected (${bqReport.connectivityTestPassed ? 'SELECT 1 verified' : 'metadata verified'}) — awaiting live patent query`
              : `Not retrieved: ${bqReport.errorMessage ?? 'BigQuery unavailable'}`,
          manualConfigurationRequired:
            bqReport.manualConfigurationHint ?? entry.manualConfigurationRequired,
        };
      }
      if (entry.sourceId === 'SRC-GEMINI-SEARCH') {
        return {
          ...entry,
          sourceMode: geminiReady ? 'live' : 'unavailable',
          connectionStatus: geminiReady
            ? 'Connected (server-side GEMINI_API_KEY)'
            : 'Not configured (GEMINI_API_KEY missing)',
          retrievalStatus: hasRetrievedGeminiSearch
            ? 'Live data retrieved (grounded commercial evidence)'
            : geminiReady
              ? 'Ready — awaiting live cluster investigation'
              : 'Not retrieved — GEMINI_API_KEY not configured',
        };
      }
      if (entry.sourceId === 'SRC-GEMINI-SYNTHESIS') {
        return {
          ...entry,
          sourceMode: geminiReady ? 'live' : 'unavailable',
          connectionStatus: geminiReady
            ? 'Connected (server-side GEMINI_API_KEY)'
            : 'Not configured (GEMINI_API_KEY missing)',
          retrievalStatus: hasRetrievedGeminiSynthesis
            ? 'Live data retrieved (structured research hypotheses)'
            : geminiReady
              ? 'Ready — awaiting S03 live synthesis'
              : 'Not retrieved — GEMINI_API_KEY not configured',
        };
      }
      if (entry.sourceId === 'SRC-WIPO-FALLBACK') {
        return {
          ...entry,
          sourceMode: uploadedWipoFallback ? 'imported' : 'unavailable',
          connectionStatus: uploadedWipoFallback
            ? `Imported (${uploadedWipoFallback.fileName})`
            : 'Ready for CSV/Excel upload',
          retrievalStatus: uploadedWipoFallback
            ? `${uploadedWipoFallback.fields.length} field(s) parsed (${uploadedWipoFallback.measurementUnit})`
            : 'No WIPO file imported yet',
        };
      }
      if (entry.sourceId === 'SRC-ZUKUNFT-2025') {
        const isCached = ds01PdfCache.status === 'cached';
        const kb =
          ds01PdfCache.byteSize != null
            ? ds01PdfCache.byteSize >= 1024 * 1024
              ? `${(ds01PdfCache.byteSize / (1024 * 1024)).toFixed(2)} MB`
              : `${Math.round(ds01PdfCache.byteSize / 1024)} KB`
            : null;
        return {
          ...entry,
          integrationMethod: 'Auto-cached reference PDF + structured taxonomy',
          connectionStatus: 'Auto-cached reference PDF + structured taxonomy',
          retrievalStatus: isCached
            ? `Cached locally (${ds01PdfCache.fileName}${kb ? ` · ${kb}` : ''}${ds01PdfCache.sha256 ? ` · sha256:${ds01PdfCache.sha256}` : ''})`
            : `Structured reference taxonomy active (PDF cache unavailable: ${ds01PdfCache.error ?? 'offline'})`,
        };
      }
      return entry;
    });

    res.json({
      entries,
      bigqueryReport: bqReport,
      runtimeDiagnostics: buildRuntimeDiagnostics(bqReport),
      geminiConfigured: geminiReady,
      wipoImported: uploadedWipoFallback,
      ds01PdfCache,
      checkedAt: new Date().toISOString(),
    });
  });

  /**
   * POST /api/bigquery/test (P05.1 + P05R3 Stage B connectivity check)
   * Explicitly probes BigQuery connectivity (metadata + SELECT 1 + dry-run).
   * Invalidates cached live assessments automatically if connectivity recovers.
   */
  app.post('/api/bigquery/test', async (_req, res) => {
    try {
      const prevConnected = getCachedBigQueryReport()?.connected ?? false;
      const report = await probeBigQueryConnectivity(true);
      const cacheInvalidated = shouldInvalidateCachesOnReconnect(
        prevConnected,
        report.connected
      );
      if (cacheInvalidated) {
        liveResponseCache.clear();
      }
      if (!report.connected && report.errorMessage) {
        lastSanitizedServerError = sanitizeErrorMessage(report.errorMessage);
      }
      res.status(200).json({
        ...report,
        cacheInvalidated,
      });
    } catch (err: unknown) {
      const safeMsg = sanitizeErrorMessage(
        err instanceof Error ? err.message : String(err)
      );
      lastSanitizedServerError = safeMsg;
      res.status(500).json({
        connected: false,
        dataRetrieved: false,
        availabilityState: 'retrieval_failed',
        errorMessage: safeMsg,
      });
    }
  });

  function isForceRefreshRequest(req: express.Request): boolean {
    return (
      req.query.forceRefresh === 'true' ||
      req.query.forceRefresh === '1' ||
      Boolean(req.body?.forceRefresh)
    );
  }

  /**
   * POST /api/live/search (P05.2 + P05.3 + P05.4)
   * Explicit search trigger (never keystroke):
   * 1. Interprets query into validated CPC/IPC clusters
   * 2. Queries BigQuery for actual deduplicated patent family counts (or marks DS03 unavailable honestly)
   * 3. Connects DS01/DS02 megatrends & grounded market needs
   */
  app.post('/api/live/search', async (req, res) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const startYear = Number(req.body?.startYear ?? 2011);
    const endYear = Number(req.body?.endYear ?? 2025);
    const forceRefresh = isForceRefreshRequest(req);

    if (!query || query.length > 160) {
      return res.status(400).json({
        error: 'Provide a technology search query between 1 and 160 characters.',
      });
    }
    if (!Number.isFinite(startYear) || !Number.isFinite(endYear) || startYear > endYear) {
      return res.status(400).json({
        error: 'Invalid analysis period: startYear must not exceed endYear.',
      });
    }

    const cacheKey = buildLiveCacheKey('search', query, startYear, endYear);

    try {
      const loaded = await liveResponseCache.getOrLoad(
        cacheKey,
        {
          forceRefresh,
          // P05R3: Never cache a failed BigQuery query as a successful empty result
          shouldCache: (value) =>
            Boolean(value.diagnostics.bigqueryDataRetrieved && !value.diagnostics.bigqueryError),
        },
        async () => {
          // 1. P05.2 Interpret technology query into validated CPC/IPC clusters
          const interpreted = await interpretTechnologySearchQuery(query);
          const retrievalDate = new Date().toISOString().slice(0, 10);

          // 2. P05.4 Connect DS01/DS02 megatrends (live grounded if Gemini configured, else DS01 reference)
          let megatrendId = interpreted.defaultMegatrendId;
          let subtrendId = interpreted.defaultSubtrendId;
          let marketNeedName = interpreted.defaultMarketNeedName;
          let megatrendStatus: TechnologyDomain['megatrendAlignmentStatus'] = 'Grey';
          let megatrendRationale =
            'Mapped to DS01 reference taxonomy; live grounded megatrend verification unavailable.';
          let megatrendLimitations =
            'Requires DS07 Google Search grounding to verify emerging market-need alignment.';
          let megatrendSources: GroundingAttribution['sources'] = [];
          let megatrendMode: 'live' | 'reference' = 'reference';

          if (isGeminiConfigured()) {
            try {
              const mtResult = await mapDomainMegatrendsLive(
                interpreted.domainName,
                interpreted.clusters.map((c) => c.clusterName),
                interpreted.defaultMegatrendId,
                interpreted.defaultSubtrendId,
                interpreted.defaultMarketNeedName
              );
              megatrendId = mtResult.megatrendId;
              subtrendId = mtResult.subtrendId;
              marketNeedName = mtResult.marketNeedName;
              megatrendStatus = mtResult.alignmentStatus;
              megatrendRationale = `${mtResult.alignmentRationale} (${mtResult.ecJrcSupplementaryNote})`;
              megatrendLimitations = mtResult.limitations;
              megatrendSources = mtResult.sources;
              megatrendMode = 'live';
            } catch (mtErr) {
              const msg = mtErr instanceof Error ? mtErr.message : String(mtErr);
              megatrendStatus = 'Grey';
              megatrendLimitations = `Live megatrend grounding failed (${msg}); showing DS01 reference taxonomy only.`;
            }
          }

          // 3. P05.3 Query BigQuery for each cluster using deterministic parameterized SQL
          const patentResults = await Promise.all(
            interpreted.clusters.map((mapping) =>
              queryClusterPatentsFromBigQuery(
                mapping,
                startYear,
                endYear,
                interpreted.overlapDisclosure
              )
            )
          );

          const patentDatasets: Record<string, PatentDatasetRecord> = {};
          let anyBigQueryData = false;
          let bigQueryError: string | null = null;

          for (const result of patentResults) {
            patentDatasets[result.dataset.clusterId] = result.dataset;
            if (result.dataRetrieved) {
              anyBigQueryData = true;
              hasRetrievedBigQueryData = true;
            } else if (result.errorMessage && !bigQueryError) {
              bigQueryError = result.errorMessage;
            }
          }

          const marketNeedId = `LIVE-MN-${interpreted.domainId}`;
          const marketNeed: MarketNeed = {
            id: marketNeedId,
            megatrendId,
            subtrendId,
            name: marketNeedName,
            domainId: interpreted.domainId,
            isAiInferredRelationship: true,
            supportingSources: megatrendSources,
            sourceId: megatrendMode === 'live' ? 'SRC-GEMINI-SEARCH' : 'SRC-EC-MEGATRENDS',
            sourceMode: megatrendMode,
            coverage: 'DS01/DS02 + Grounded Market Need Analysis',
            retrievalDate,
            evidenceIds: [],
            epistemicCategory: 'ai_interpretation',
          };

          const domain: TechnologyDomain = {
            id: interpreted.domainId,
            name: interpreted.domainName,
            megatrendId,
            subtrendId,
            marketNeedId,
            scopeSummary: interpreted.scopeSummary,
            clusterOverlapDisclosure: interpreted.overlapDisclosure,
            uniqueDomainFamilyTotal: null,
            megatrendAlignmentStatus: megatrendStatus,
            megatrendAlignmentRationale: megatrendRationale,
            megatrendLimitations,
            sourceId: interpreted.usedCuratedBlueprint ? 'SRC-CPC-SCHEME' : 'SRC-GEMINI-SYNTHESIS',
            sourceMode: interpreted.usedCuratedBlueprint ? 'reference' : 'live',
            coverage: `${startYear}–${endYear}`,
            retrievalDate,
            evidenceIds: [],
            epistemicCategory: interpreted.usedCuratedBlueprint
              ? 'observed_factual'
              : 'ai_interpretation',
          };

          const clusters: TechnologyCluster[] = interpreted.clusters.map((mapping) => ({
            id: mapping.clusterId,
            domainId: interpreted.domainId,
            name: mapping.clusterName,
            description: mapping.classificationReference,
            cpcIpcClassification: Array.from(
              new Set([...mapping.cpcCodes, ...mapping.ipcCodes])
            ),
            seededMegatrendStatus: megatrendStatus ?? 'Grey',
            seededDemandStatus: 'Grey', // Derived strictly after DS07 retrieval
            seededIpStatus: 'Grey', // Derived strictly after DS09 synthesis
            classificationMapping: mapping,
            sourceId: interpreted.usedCuratedBlueprint ? 'SRC-CPC-SCHEME' : 'SRC-GEMINI-SYNTHESIS',
            sourceMode: interpreted.usedCuratedBlueprint ? 'reference' : 'live',
            coverage: mapping.wipoTechnologyField ?? 'CPC / WIPO IPC classification mapping',
            retrievalDate,
            evidenceIds: [],
            epistemicCategory: interpreted.usedCuratedBlueprint
              ? 'observed_factual'
              : 'ai_interpretation',
          }));

          return {
            query,
            megatrends: DS01_MEGATRENDS,
            subtrends: DS01_SUBTRENDS,
            marketNeeds: [marketNeed],
            domains: [domain],
            clusters,
            patentDatasets,
            diagnostics: {
              bigqueryConnected: patentResults.some((r) => r.connected),
              bigqueryDataRetrieved: anyBigQueryData,
              bigqueryError: bigQueryError,
              bigqueryReport: getCachedBigQueryReport(),
              megatrendMode,
              classificationSource: interpreted.usedCuratedBlueprint
                ? 'DS04/DS05 Curated Official Blueprint'
                : 'Gemini-assisted + CPC/IPC Syntax Validated',
            },
          };
        }
      );

      return res.json({
        ...loaded.value,
        cached: loaded.cached,
        retrievedAt: loaded.retrievedAt,
        cachedAt: loaded.cached ? loaded.retrievedAt : undefined,
      });
    } catch (err: unknown) {
      const safeMsg = sanitizeErrorMessage(
        err instanceof Error ? err.message : String(err)
      );
      lastSanitizedServerError = safeMsg;
      return res.status(503).json({
        error: safeMsg ?? 'Live technology search failed.',
        sourceMode: 'unavailable',
      });
    }
  });

  /**
   * POST /api/live/commercial-evidence (P05.5 — DS07)
   * Retrieves Google Search grounded commercial intelligence for a cluster.
   */
  app.post('/api/live/commercial-evidence', async (req, res) => {
    const clusterId = typeof req.body?.clusterId === 'string' ? req.body.clusterId.trim() : '';
    const clusterName =
      typeof req.body?.clusterName === 'string' ? req.body.clusterName.trim() : '';
    const domainName =
      typeof req.body?.domainName === 'string' ? req.body.domainName.trim() : '';
    const cpcCodes: string[] = Array.isArray(req.body?.cpcCodes)
      ? Array.from(new Set<string>(req.body.cpcCodes.map(String))).slice(0, 10)
      : [];
    const startYear = Number(req.body?.startYear ?? 2011);
    const endYear = Number(req.body?.endYear ?? 2025);
    const forceRefresh = isForceRefreshRequest(req);

    if (!clusterId || !clusterName || !domainName) {
      return res.status(400).json({
        error: 'clusterId, clusterName, and domainName are required.',
      });
    }

    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in the server runtime; DS07 Google Search grounded commercial intelligence is unavailable.',
        sourceId: 'SRC-GEMINI-SEARCH',
        sourceMode: 'unavailable',
      });
    }

    const cacheKey = buildLiveCacheKey('commercial', clusterId, startYear, endYear);

    try {
      const loaded = await liveResponseCache.getOrLoad<{
        evidence: CommercialEvidence[];
        attribution: GroundingAttribution;
      }>(
        cacheKey,
        {
          forceRefresh,
          shouldCache: (r) => r.evidence.length > 0,
        },
        async () => {
          const result = await retrieveGroundedCommercialEvidence({
            clusterId,
            clusterName,
            domainName,
            cpcCodes,
          });
          if (result.evidence.length > 0) {
            hasRetrievedGeminiSearch = true;
          }
          return result;
        }
      );

      return res.json({
        evidence: loaded.cached
          ? loaded.value.evidence.map((e) => ({ ...e, sourceMode: 'cached_real' as const }))
          : loaded.value.evidence,
        attribution: { ...loaded.value.attribution, cached: loaded.cached },
        cached: loaded.cached,
        retrievedAt: loaded.retrievedAt,
        cachedAt: loaded.cached ? loaded.retrievedAt : undefined,
      });
    } catch (err: unknown) {
      const safeMsg = sanitizeErrorMessage(
        err instanceof Error ? err.message : String(err)
      );
      lastSanitizedServerError = safeMsg;
      return res.status(502).json({
        error: `DS07 Google Search grounding failed: ${safeMsg ?? 'Unknown error'}`,
        sourceId: 'SRC-GEMINI-SEARCH',
        sourceMode: 'unavailable',
      });
    }
  });

  /**
   * POST /api/live/opportunities (P05.6 — DS09 / DS08 synthesis)
   * Generates structured research opportunity hypotheses grounded in actual upstream evidence.
   */
  app.post('/api/live/opportunities', async (req, res) => {
    const clusterId = typeof req.body?.clusterId === 'string' ? req.body.clusterId.trim() : '';
    const clusterName =
      typeof req.body?.clusterName === 'string' ? req.body.clusterName.trim() : '';
    const domainName =
      typeof req.body?.domainName === 'string' ? req.body.domainName.trim() : '';
    const megatrendName =
      typeof req.body?.megatrendName === 'string' ? req.body.megatrendName.trim() : 'Unavailable';
    const marketNeedName =
      typeof req.body?.marketNeedName === 'string'
        ? req.body.marketNeedName.trim()
        : 'Unavailable';
    const cpcCodes: string[] = Array.isArray(req.body?.cpcCodes)
      ? Array.from(new Set<string>(req.body.cpcCodes.map(String))).slice(0, 12)
      : [];
    const startYear = Number(req.body?.startYear ?? 2011);
    const endYear = Number(req.body?.endYear ?? 2025);
    const patentDataset = (req.body?.patentDataset ?? null) as PatentDatasetRecord | null;
    const commercialEvidence = (
      Array.isArray(req.body?.commercialEvidence) ? req.body.commercialEvidence : []
    ) as CommercialEvidence[];
    const forceRefresh = isForceRefreshRequest(req);

    if (!clusterId || !clusterName || !domainName) {
      return res.status(400).json({
        error: 'clusterId, clusterName, and domainName are required.',
      });
    }

    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in the server runtime; DS09 Research Opportunity Synthesis is unavailable.',
        sourceId: 'SRC-GEMINI-SYNTHESIS',
        sourceMode: 'unavailable',
      });
    }

    const cacheKey = buildLiveCacheKey('opportunities', clusterId, startYear, endYear);

    try {
      const loaded = await liveResponseCache.getOrLoad<ResearchOpportunity[]>(
        cacheKey,
        {
          forceRefresh,
          shouldCache: (opps) => opps.some((o) => !o.isInsufficientEvidence),
        },
        async () => {
          const momentum =
            patentDataset && patentDataset.series.length > 0
              ? computeTechnologyMomentum(patentDataset, startYear, endYear)
              : null;

          const representativePublications: RepresentativePatentPublication[] =
            patentDataset?.representativePublications ?? [];
          const dataLimitations = patentDataset?.dataLimitations ?? [
            'Historical patent counts were unavailable for this synthesis run.',
          ];

          const opportunities = await synthesizeLiveResearchOpportunities({
            domainName,
            clusterId,
            clusterName,
            cpcCodes,
            megatrendName,
            marketNeedName,
            momentum,
            representativePublications,
            commercialEvidence,
            dataLimitations,
            startYear,
            endYear,
          });

          if (opportunities.some((o) => !o.isInsufficientEvidence)) {
            hasRetrievedGeminiSynthesis = true;
          }

          return opportunities;
        }
      );

      return res.json({
        opportunities: loaded.cached
          ? loaded.value.map((o) => ({ ...o, sourceMode: 'cached_real' as const }))
          : loaded.value,
        cached: loaded.cached,
        retrievedAt: loaded.retrievedAt,
        cachedAt: loaded.cached ? loaded.retrievedAt : undefined,
      });
    } catch (err: unknown) {
      const safeMsg = sanitizeErrorMessage(
        err instanceof Error ? err.message : String(err)
      );
      lastSanitizedServerError = safeMsg;
      return res.status(502).json({
        error: `DS09 Research Opportunity Synthesis failed: ${safeMsg ?? 'Unknown error'}`,
        sourceId: 'SRC-GEMINI-SYNTHESIS',
        sourceMode: 'unavailable',
      });
    }
  });

  /**
   * POST /api/decisions/assess (P06 — Optional Experimental F07: Gemini Decision 1)
   * Executes strictly decoupled Criterion Importance (score) and Opportunity Performance +
   * Evidence Sufficiency (noul + score) calls server-side with zero output tokens.
   * Degrades gracefully with { available: false, error } without affecting S01–S03.
   */
  app.post('/api/decisions/assess', async (req, res) => {
    const body = (req.body ?? {}) as Partial<DecisionAssessRequestInput>;
    const domainName = typeof body.domainName === 'string' ? body.domainName.trim() : '';
    const clusterName = typeof body.clusterName === 'string' ? body.clusterName.trim() : '';
    const clusterId =
      typeof body.clusterId === 'string' && body.clusterId.trim()
        ? body.clusterId.trim()
        : clusterName;
    const megatrendName =
      typeof body.megatrendName === 'string' && body.megatrendName.trim()
        ? body.megatrendName.trim()
        : 'Unavailable';
    const marketNeedName =
      typeof body.marketNeedName === 'string' && body.marketNeedName.trim()
        ? body.marketNeedName.trim()
        : 'Unavailable';
    const opportunities = Array.isArray(body.opportunities) ? body.opportunities : [];
    const commercialEvidence = Array.isArray(body.commercialEvidence)
      ? body.commercialEvidence
      : [];
    const forceRefresh = isForceRefreshRequest(req);

    if (!domainName || !clusterName || opportunities.length === 0) {
      return res.status(400).json({
        available: false,
        model: 'gemini-decision-1',
        error: 'domainName, clusterName, and at least one opportunity are required.',
      });
    }

    const assessReq: DecisionAssessRequestInput = {
      domainName,
      clusterId,
      clusterName,
      megatrendName,
      marketNeedName,
      dataMode: body.dataMode === 'synthetic' ? 'synthetic' : 'live',
      patentSummary: body.patentSummary ?? {},
      commercialEvidence,
      opportunities,
      customCriteria: body.customCriteria,
      forceRefresh,
    };

    const resolvedCriteria = resolveDecisionCriteria(assessReq.customCriteria);
    const cacheKey = buildDecisionCacheKey(assessReq, resolvedCriteria);

    try {
      const loaded = await liveResponseCache.getOrLoad(
        cacheKey,
        {
          forceRefresh,
          shouldCache: (result) => result.available === true,
        },
        async () => runDecision1Assessment(assessReq)
      );

      if (!loaded.value.available) {
        return res.status(200).json(loaded.value);
      }

      return res.json({
        ...loaded.value,
        telemetry: {
          ...loaded.value.telemetry,
          cached: loaded.cached,
          retrievedAt: loaded.retrievedAt,
        },
      });
    } catch (err: unknown) {
      const safeMsg = sanitizeErrorMessage(
        err instanceof Error ? err.message : String(err)
      );
      lastSanitizedServerError = safeMsg;
      return res.status(200).json({
        available: false,
        model: 'gemini-decision-1',
        error: safeMsg ?? 'Gemini Decision 1 assessment failed.',
      });
    }
  });

  /**
   * POST /api/decisions/explain (P06 — Optional Generative Interpretation Note)
   * Explicitly separate from Decision 1 calibrated probabilities; uses standard generative Gemini.
   */
  app.post('/api/decisions/explain', async (req, res) => {
    const domainName =
      typeof req.body?.domainName === 'string' ? req.body.domainName.trim() : '';
    const clusterName =
      typeof req.body?.clusterName === 'string' ? req.body.clusterName.trim() : '';
    const weightModeLabel =
      typeof req.body?.weightModeLabel === 'string'
        ? req.body.weightModeLabel.trim()
        : 'AI-derived weights';
    const rankings = Array.isArray(req.body?.rankings) ? req.body.rankings : [];
    const sensitivity = req.body?.sensitivity ?? null;

    if (!domainName || !clusterName || rankings.length === 0) {
      return res.status(400).json({
        available: false,
        model: 'gemini-4-hydrogen',
        label:
          'AI-Generated Interpretation (Generative Gemini) — separate from Decision 1 probabilities',
        error: 'domainName, clusterName, and computed rankings are required.',
      });
    }

    const explanation = await generateDecisionInterpretationNote({
      domainName,
      clusterName,
      weightModeLabel,
      rankings,
      sensitivity,
    });
    return res.status(200).json(explanation);
  });

  /**
   * POST /api/wipo/import (DS06 — Fallback WIPO CSV / Excel Import)
   */
  app.post('/api/wipo/import', (req, res) => {
    const fileName =
      typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : 'wipo-import.csv';
    const contentBase64 =
      typeof req.body?.contentBase64 === 'string' ? req.body.contentBase64 : '';
    const textContent =
      typeof req.body?.textContent === 'string' ? req.body.textContent : '';

    if (!contentBase64 && !textContent) {
      return res.status(400).json({
        error: 'Provide a CSV or Excel file payload (contentBase64 or textContent).',
      });
    }

    if (!/\.(csv|xlsx|xls)$/i.test(fileName)) {
      return res.status(400).json({
        error: 'Only .csv, .xlsx, and .xls WIPO IP Statistics files are supported.',
      });
    }

    try {
      const parsed = contentBase64
        ? parseWipoDatasetBuffer(Buffer.from(contentBase64, 'base64'), fileName)
        : parseWipoDatasetBuffer(textContent, fileName);

      uploadedWipoFallback = parsed;
      return res.json({ dataset: parsed });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return res.status(400).json({ error: message });
    }
  });

  /**
   * GET /api/reference/ds01/status
   * Ensures the official Zukunftsinstitut Megatrend Map 2025 PDF is cached locally and returns metadata.
   */
  app.get('/api/reference/ds01/status', async (_req, res) => {
    const metadata = await ensureDs01PdfCached(false);
    return res.json(metadata);
  });

  /**
   * POST /api/reference/ds01/refresh
   * Forces a fresh download of the official DS01 Megatrend Map 2025 PDF into the local server cache.
   */
  app.post('/api/reference/ds01/refresh', async (_req, res) => {
    const metadata = await ensureDs01PdfCached(true);
    return res.json(metadata);
  });

  /**
   * GET /api/reference/ds01/pdf
   * Serves the locally cached official Zukunftsinstitut Megatrend Map 2025 PDF inline.
   */
  app.get('/api/reference/ds01/pdf', async (_req, res) => {
    const metadata = await ensureDs01PdfCached(false);
    if (metadata.status !== 'cached' || !fs.existsSync(DS01_PDF_CACHE_PATH)) {
      return res.status(503).json({
        error:
          metadata.error ??
          'DS01 Megatrend Map 2025 PDF is currently unavailable; structured reference taxonomy remains active.',
        status: 'unavailable',
      });
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${DS01_PDF_FILE_NAME}"`
    );
    return res.sendFile(DS01_PDF_CACHE_PATH);
  });

  // Mount Vite middleware in development or serve built dist/ in production (Cloud Run compatible)
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TechForesight server listening on http://0.0.0.0:${PORT}`);
    // Warm DS01 reference PDF cache asynchronously (non-blocking)
    warmDs01PdfCache();
  });
}

void startServer();
