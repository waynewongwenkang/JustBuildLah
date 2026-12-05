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
import { buildCacheKey, liveResponseCache } from './server/cache';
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
let uploadedMegatrendPdfMeta: { fileName: string; uploadedAt: string; sizeBytes: number } | null = null;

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
      if (entry.sourceId === 'SRC-ZUKUNFT-2025' && uploadedMegatrendPdfMeta) {
        return {
          ...entry,
          retrievalStatus: `Reference taxonomy active + PDF attached (${uploadedMegatrendPdfMeta.fileName})`,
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
      megatrendPdfMeta: uploadedMegatrendPdfMeta,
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
    const forceRefresh = Boolean(req.body?.forceRefresh);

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

    const cacheKey = buildCacheKey({
      endpoint: 'live-search',
      query: query.toLowerCase(),
      startYear,
      endYear,
      sourceVersion: 'p05-v1',
    });

    if (!forceRefresh) {
      const cached = liveResponseCache.get<Record<string, unknown>>(cacheKey);
      if (cached) {
        return res.json({
          ...cached.value,
          cached: true,
          cachedAt: cached.createdAt,
        });
      }
    }

    try {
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
        cpcIpcClassification: [...mapping.cpcCodes, ...mapping.ipcCodes],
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

      const payload = {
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
        retrievedAt: new Date().toISOString(),
        cached: false,
      };

      // P05R3: Never cache a failed BigQuery query as a successful empty result
      if (anyBigQueryData && !bigQueryError) {
        liveResponseCache.set(cacheKey, payload);
      }

      return res.json(payload);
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
    const cpcCodes = Array.isArray(req.body?.cpcCodes)
      ? req.body.cpcCodes.map(String).slice(0, 10)
      : [];
    const forceRefresh = Boolean(req.body?.forceRefresh);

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

    const cacheKey = buildCacheKey({
      endpoint: 'live-commercial-evidence',
      clusterId,
      clusterName: clusterName.toLowerCase(),
      domainName: domainName.toLowerCase(),
      sourceVersion: 'ds07-v1',
    });

    if (!forceRefresh) {
      const cached = liveResponseCache.get<{
        evidence: CommercialEvidence[];
        attribution: GroundingAttribution;
      }>(cacheKey);
      if (cached) {
        return res.json({
          evidence: cached.value.evidence.map((e) => ({ ...e, sourceMode: 'cached_real' })),
          attribution: { ...cached.value.attribution, cached: true },
          cached: true,
          cachedAt: cached.createdAt,
        });
      }
    }

    try {
      const result = await retrieveGroundedCommercialEvidence({
        clusterId,
        clusterName,
        domainName,
        cpcCodes,
      });

      if (result.evidence.length > 0) {
        hasRetrievedGeminiSearch = true;
        liveResponseCache.set(cacheKey, result);
      }

      return res.json({
        ...result,
        cached: false,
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
   * POST /api/live/opportunities (P05.6 — DS09)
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
    const cpcCodes = Array.isArray(req.body?.cpcCodes)
      ? req.body.cpcCodes.map(String).slice(0, 12)
      : [];
    const startYear = Number(req.body?.startYear ?? 2011);
    const endYear = Number(req.body?.endYear ?? 2025);
    const patentDataset = (req.body?.patentDataset ?? null) as PatentDatasetRecord | null;
    const commercialEvidence = (
      Array.isArray(req.body?.commercialEvidence) ? req.body.commercialEvidence : []
    ) as CommercialEvidence[];
    const forceRefresh = Boolean(req.body?.forceRefresh);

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

    const evidenceSignature = commercialEvidence
      .map((e) => `${e.id}:${e.statement.slice(0, 24)}`)
      .join('|');
    const cacheKey = buildCacheKey({
      endpoint: 'live-opportunities',
      clusterId,
      startYear,
      endYear,
      evidenceSignature,
      patentCount: patentDataset?.series?.length ?? 0,
      sourceVersion: 'ds09-v1',
    });

    if (!forceRefresh) {
      const cached = liveResponseCache.get<ResearchOpportunity[]>(cacheKey);
      if (cached) {
        return res.json({
          opportunities: cached.value.map((o) => ({ ...o, sourceMode: 'cached_real' })),
          cached: true,
          cachedAt: cached.createdAt,
        });
      }
    }

    try {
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
        liveResponseCache.set(cacheKey, opportunities);
      }

      return res.json({
        opportunities,
        cached: false,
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
   * POST /api/taxonomy/upload (DS01 — Optional Megatrend Map PDF metadata attachment)
   */
  app.post('/api/taxonomy/upload', (req, res) => {
    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : '';
    const sizeBytes = Number(req.body?.sizeBytes ?? 0);
    if (!fileName || !/\.pdf$/i.test(fileName)) {
      return res.status(400).json({
        error: 'Upload a Zukunftsinstitut Megatrend Map PDF file (.pdf).',
      });
    }
    uploadedMegatrendPdfMeta = {
      fileName,
      uploadedAt: new Date().toISOString(),
      sizeBytes: Number.isFinite(sizeBytes) ? Math.max(0, Math.trunc(sizeBytes)) : 0,
    };
    return res.json({ megatrendPdfMeta: uploadedMegatrendPdfMeta });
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
  });
}

void startServer();
