import { BigQuery } from '@google-cloud/bigquery';
import {
  BIGQUERY_PATENTS_TABLE,
  buildClusterAnnualPatentQuery,
  buildRepresentativePublicationsQuery,
  mapBigQueryRowsToSeries,
} from './patentQuery';
import {
  classifyBigQueryError,
  resolveBigQueryLocation,
  resolveServerRuntimeConfig,
  sanitizeErrorMessage,
} from './serviceDiagnostics';
import type {
  BigQueryConnectivityReport,
  PatentDatasetRecord,
  RepresentativePatentPublication,
  ServiceAvailabilityState,
  TechnologyClassificationMapping,
} from '../src/types/foresight';

const TARGET_SCHEMA_FIELDS = [
  'publication_number',
  'family_id',
  'priority_date',
  'filing_date',
  'publication_date',
  'country_code',
  'title_localized',
  'abstract_localized',
  'cpc',
  'ipc',
  'assignee_harmonized',
];

export const CONNECTIVITY_TEST_SQL = 'SELECT 1 AS connectivity_test;';

const STARTER_MEMBRANE_DRYRUN_SQL = `
WITH matched_families AS (
  SELECT DISTINCT p.family_id
  FROM \`patents-public-data.patents.publications\` AS p
  WHERE p.family_id IS NOT NULL
    AND p.family_id != ''
    AND EXISTS (
      SELECT 1
      FROM UNNEST(p.cpc) AS c
      WHERE REGEXP_CONTAINS(REPLACE(c.code, ' ', ''), r'^B01D(67|69|71)/')
    )
),
family_dates AS (
  SELECT p.family_id, MIN(p.priority_date) AS earliest_priority_date
  FROM \`patents-public-data.patents.publications\` AS p
  INNER JOIN matched_families AS f ON p.family_id = f.family_id
  WHERE p.priority_date > 0
  GROUP BY p.family_id
),
annual_activity AS (
  SELECT
    EXTRACT(YEAR FROM SAFE.PARSE_DATE('%Y%m%d', CAST(earliest_priority_date AS STRING))) AS priority_year,
    COUNT(*) AS patent_family_count
  FROM family_dates
  GROUP BY priority_year
)
SELECT priority_year, patent_family_count
FROM annual_activity
WHERE priority_year BETWEEN 2011 AND 2025
ORDER BY priority_year;
`.trim();

/**
 * Minimal BigQuery client interface enabling Stage A controlled mock testing
 * alongside real production @google-cloud/bigquery execution.
 */
export interface BigQueryClientLike {
  getProjectId(): Promise<string>;
  dataset(
    id: string,
    options?: { projectId?: string }
  ): {
    table(id: string): {
      getMetadata(): Promise<[Record<string, unknown>]>;
    };
  };
  createQueryJob(options: {
    query: string;
    params?: Record<string, unknown>;
    location?: string;
    dryRun?: boolean;
  }): Promise<
    [
      {
        id?: string;
        metadata?: {
          statistics?: { totalBytesProcessed?: string | number };
        };
        getQueryResults?: () => Promise<[Array<Record<string, unknown>>]>;
      },
    ]
  >;
  query(options: {
    query: string;
    params?: Record<string, unknown>;
    location?: string;
  }): Promise<[Array<Record<string, unknown>>]>;
}

function createBigQueryClient(): BigQuery {
  const cfg = resolveServerRuntimeConfig();
  return new BigQuery({
    projectId: cfg.bigqueryProjectId,
    location: resolveBigQueryLocation(),
  });
}

function buildManualHint(
  availabilityState: ServiceAvailabilityState,
  errorMessage: string | null,
  projectId: string | null
): string | null {
  if (!errorMessage) return null;
  if (availabilityState === 'api_unavailable') {
    return `Enable the BigQuery API (bigquery.googleapis.com) in Google Cloud project "${projectId ?? 'your hackathon project'}" and deploy to Cloud Run with a service identity holding roles/bigquery.jobUser, or set BIGQUERY_PROJECT_ID to a BigQuery-enabled GCP project.`;
  }
  if (availabilityState === 'permission_denied') {
    return `Grant roles/bigquery.jobUser (and roles/bigquery.dataViewer if querying private tables) to the Cloud Run runtime service account in project "${projectId ?? 'your hackathon project'}".`;
  }
  if (availabilityState === 'not_configured') {
    return 'Attach a Google Cloud runtime service account (Application Default Credentials) and set BIGQUERY_PROJECT_ID and BIGQUERY_LOCATION=US in Cloud Run.';
  }
  return 'Check BigQuery API availability, query location (US), and project IAM permissions.';
}

let cachedConnectivityReport: BigQueryConnectivityReport | null = null;
let lastSuccessfulRetrievalAt: string | null = null;
let lastSuccessfulJobId: string | null = null;

export function getCachedBigQueryReport(): BigQueryConnectivityReport | null {
  return cachedConnectivityReport;
}

export function resetBigQueryDiagnosticsForTests(): void {
  cachedConnectivityReport = null;
  lastSuccessfulRetrievalAt = null;
  lastSuccessfulJobId = null;
}

/**
 * P05.1 + P05R3 — Executes a real BigQuery connectivity probe:
 * 1. Table metadata & schema verification on patents-public-data.patents.publications
 * 2. Live execution test: SELECT 1 AS connectivity_test; (records job ID)
 * 3. Dry-run byte estimate on starter CPC query
 * Sanitises all errors and classifies into explicit P05R3 ServiceAvailabilityState values.
 */
export async function probeBigQueryConnectivity(
  forceRefresh = false,
  clientOverride?: BigQueryClientLike
): Promise<BigQueryConnectivityReport> {
  if (cachedConnectivityReport && !forceRefresh && !clientOverride) {
    return cachedConnectivityReport;
  }

  const cfg = resolveServerRuntimeConfig();
  const bq: BigQueryClientLike =
    clientOverride ?? (createBigQueryClient() as unknown as BigQueryClientLike);
  const checkedAt = new Date().toISOString();
  let projectId: string | null = cfg.bigqueryProjectId;

  try {
    projectId = (await bq.getProjectId()) || cfg.bigqueryProjectId;
  } catch {
    projectId = cfg.bigqueryProjectId;
  }

  let location: string | null = null;
  let lastModifiedIso: string | null = null;
  let numRows: string | null = null;
  let verifiedSchemaFields: string[] = [];
  let dryRunBytesProcessed: number | null = null;
  let connected = false;
  let connectivityTestPassed = false;
  let connectivityTestJobId: string | null = null;
  let errorCode: string | number | null = null;
  let errorMessage: string | null = null;
  let availabilityState: ServiceAvailabilityState = 'checking_connectivity';

  try {
    // 1. Verify dataset metadata & location on public table
    const table = bq
      .dataset('patents', { projectId: 'patents-public-data' })
      .table('publications');
    const [metadata] = await table.getMetadata();

    location =
      typeof metadata.location === 'string'
        ? metadata.location
        : cfg.bigqueryLocation;
    lastModifiedIso = metadata.lastModifiedTime
      ? new Date(Number(metadata.lastModifiedTime)).toISOString()
      : null;
    numRows = metadata.numRows ? String(metadata.numRows) : null;

    const schemaObj = metadata.schema as
      | { fields?: Array<{ name?: string }> }
      | undefined;
    const schemaFields = schemaObj?.fields ?? [];
    const schemaNames = new Set(schemaFields.map((f) => f.name ?? ''));
    verifiedSchemaFields = TARGET_SCHEMA_FIELDS.filter((f) => schemaNames.has(f));

    // 2. Stage B connectivity check: SELECT 1 AS connectivity_test;
    const queryLocation = resolveBigQueryLocation();
    const [connJob] = await bq.createQueryJob({
      query: CONNECTIVITY_TEST_SQL,
      location: queryLocation,
    });
    connectivityTestJobId = connJob.id ?? null;
    if (connJob.getQueryResults) {
      const [connRows] = await connJob.getQueryResults();
      connectivityTestPassed =
        Array.isArray(connRows) &&
        connRows.length > 0 &&
        Number(connRows[0]?.connectivity_test) === 1;
    } else {
      connectivityTestPassed = true;
    }

    // 3. Dry-run estimate against patents-public-data.patents.publications
    const [dryJob] = await bq.createQueryJob({
      query: STARTER_MEMBRANE_DRYRUN_SQL,
      location: queryLocation,
      dryRun: true,
    });
    const rawBytes = dryJob.metadata?.statistics?.totalBytesProcessed;
    dryRunBytesProcessed = rawBytes ? Number(rawBytes) : null;

    connected = connectivityTestPassed;
    availabilityState = lastSuccessfulRetrievalAt
      ? 'live_data_retrieved'
      : 'connected';
  } catch (err: unknown) {
    const e = err as { code?: string | number; message?: string };
    errorCode = e?.code ?? 'BIGQUERY_ERROR';
    errorMessage = sanitizeErrorMessage(e?.message ?? String(err));
    availabilityState = classifyBigQueryError(errorCode, errorMessage);
    connected = false;
  }

  const report: BigQueryConnectivityReport = {
    checkedAt,
    projectId,
    configuredLocation: cfg.bigqueryLocation,
    tableId: BIGQUERY_PATENTS_TABLE,
    availabilityState,
    connected,
    dataRetrieved: Boolean(lastSuccessfulRetrievalAt),
    connectivityTestPassed,
    connectivityTestJobId,
    lastSuccessfulRetrievalAt,
    lastSuccessfulJobId,
    location,
    lastModifiedIso,
    numRows,
    verifiedSchemaFields,
    dryRunBytesProcessed,
    errorCode,
    errorMessage,
    manualConfigurationHint: buildManualHint(
      availabilityState,
      errorMessage,
      projectId
    ),
  };

  if (!clientOverride) {
    cachedConnectivityReport = report;
  }
  return report;
}

export interface LivePatentQueryResult {
  dataset: PatentDatasetRecord;
  connected: boolean;
  dataRetrieved: boolean;
  availabilityState: ServiceAvailabilityState;
  jobId: string | null;
  errorMessage: string | null;
}

/**
 * P05.3 + P05R3 — Retrieves actual annual deduplicated simple patent family counts and
 * representative publications from BigQuery using deterministic parameterized SQL.
 * Never fabricates counts or treats permission/API errors as zero patent activity.
 */
export async function queryClusterPatentsFromBigQuery(
  mapping: TechnologyClassificationMapping,
  startYear: number,
  endYear: number,
  overlapDisclosure?: string | null,
  clientOverride?: BigQueryClientLike
): Promise<LivePatentQueryResult> {
  const cfg = resolveServerRuntimeConfig();
  const bq: BigQueryClientLike =
    clientOverride ?? (createBigQueryClient() as unknown as BigQueryClientLike);
  const retrievalDate = new Date().toISOString().slice(0, 10);
  const queryLocation = resolveBigQueryLocation();

  const built = buildClusterAnnualPatentQuery(mapping, startYear, endYear);
  const probe = await probeBigQueryConnectivity(false, clientOverride);

  if (!probe.connected) {
    const safeErr =
      sanitizeErrorMessage(probe.errorMessage) ?? 'BigQuery API is unavailable.';
    return {
      connected: false,
      dataRetrieved: false,
      availabilityState: probe.availabilityState,
      jobId: null,
      errorMessage: safeErr,
      dataset: {
        clusterId: mapping.clusterId,
        dateBasis: 'earliest_priority_year',
        sourceDataset: `Google Patents Public Data (${BIGQUERY_PATENTS_TABLE})`,
        extractionDate: retrievalDate,
        coveragePeriod: { startYear, endYear },
        cpcIpcClassification: [...built.validatedCpcCodes, ...built.validatedIpcCodes],
        series: [],
        dataLimitations: [
          `BigQuery connectivity unavailable (${probe.availabilityState}): ${safeErr}`,
          ...(probe.manualConfigurationHint ? [probe.manualConfigurationHint] : []),
        ],
        sourceId: 'SRC-BQ-PATENTS',
        sourceMode: 'unavailable',
        coverage: `${startYear}–${endYear} (Unavailable — BigQuery ${probe.availabilityState.replace(/_/g, ' ')})`,
        retrievalDate,
        evidenceIds: [],
        epistemicCategory: 'missing_evidence',
        overlapDisclosure: overlapDisclosure ?? null,
        measurementUnit: 'deduplicated_patent_families',
        unavailableReason: safeErr,
      },
    };
  }

  try {
    // 1. Dry-run validation before executing analytical query
    const [dryJob] = await bq.createQueryJob({
      query: built.query,
      params: built.params,
      location: queryLocation,
      dryRun: true,
    });
    const dryRunBytes = dryJob.metadata?.statistics?.totalBytesProcessed
      ? Number(dryJob.metadata.statistics.totalBytesProcessed)
      : null;

    // 2. Execute parameterized annual simple patent family query (track job ID)
    let annualRows: Array<Record<string, unknown>> = [];
    let queryJobId: string | null = null;
    const [execJob] = await bq.createQueryJob({
      query: built.query,
      params: built.params,
      location: queryLocation,
    });
    queryJobId = execJob.id ?? null;
    if (execJob.getQueryResults) {
      const [rows] = await execJob.getQueryResults();
      annualRows = rows;
    } else {
      const [rows] = await bq.query({
        query: built.query,
        params: built.params,
        location: queryLocation,
      });
      annualRows = rows;
    }

    const series = mapBigQueryRowsToSeries(
      annualRows as Array<{
        priority_year: number | string;
        patent_family_count: number | string;
      }>,
      new Date().getUTCFullYear()
    );

    // 3. Retrieve representative publications (best-effort; never breaks annual series)
    let representativePublications: RepresentativePatentPublication[] = [];
    try {
      const repBuilt = buildRepresentativePublicationsQuery(
        mapping,
        startYear,
        endYear,
        6
      );
      const [repRows] = await bq.query({
        query: repBuilt.query,
        params: repBuilt.params,
        location: queryLocation,
      });
      representativePublications = (
        repRows as Array<{
          publication_number?: string;
          family_id?: string;
          priority_date?: string;
          country_code?: string;
          title_en?: string;
          assignees?: string[];
        }>
      )
        .filter((r) => Boolean(r.publication_number))
        .map((r) => ({
          publicationNumber: String(r.publication_number),
          familyId: String(r.family_id ?? ''),
          priorityDate: String(r.priority_date ?? ''),
          countryCode: String(r.country_code ?? ''),
          title: String(r.title_en ?? 'Title unavailable in English'),
          assignees: Array.isArray(r.assignees) ? r.assignees.map(String) : [],
        }));
    } catch {
      representativePublications = [];
    }

    const retrievedNow = new Date().toISOString();
    if (series.length > 0 && !clientOverride) {
      lastSuccessfulRetrievalAt = retrievedNow;
      lastSuccessfulJobId = queryJobId;
      if (cachedConnectivityReport) {
        cachedConnectivityReport = {
          ...cachedConnectivityReport,
          dataRetrieved: true,
          availabilityState: 'live_data_retrieved',
          lastSuccessfulRetrievalAt,
          lastSuccessfulJobId,
        };
      }
    }

    const actualStart = series.length > 0 ? series[0].year : startYear;
    const actualEnd = series.length > 0 ? series[series.length - 1].year : endYear;

    return {
      connected: true,
      dataRetrieved: series.length > 0,
      availabilityState: series.length > 0 ? 'live_data_retrieved' : 'connected',
      jobId: queryJobId,
      errorMessage: null,
      dataset: {
        clusterId: mapping.clusterId,
        dateBasis: 'earliest_priority_year',
        sourceDataset: `Google Patents Public Data (${BIGQUERY_PATENTS_TABLE})`,
        extractionDate: retrievalDate,
        coveragePeriod: { startYear: actualStart, endYear: actualEnd },
        cpcIpcClassification: [...built.validatedCpcCodes, ...built.validatedIpcCodes],
        series,
        dataLimitations: [
          mapping.mappingLimitations,
          'Simple patent family counts are deduplicated by family_id using earliest valid priority year.',
          'Recent priority years are subject to ~18-month international patent publication lag and are not interpreted as decline.',
          ...(overlapDisclosure ? [overlapDisclosure] : []),
        ],
        representativePublications,
        datasetFreshness: probe.lastModifiedIso,
        bigqueryDryRunBytes: dryRunBytes,
        queryParameters: built.params,
        overlapDisclosure: overlapDisclosure ?? null,
        measurementUnit: 'deduplicated_patent_families',
        sourceId: 'SRC-BQ-PATENTS',
        sourceMode: 'live',
        coverage: `${actualStart}–${actualEnd} (Live BigQuery · Google Patents Public Data)`,
        retrievalDate,
        evidenceIds: [],
        epistemicCategory: 'observed_factual',
      },
    };
  } catch (err: unknown) {
    const e = err as { code?: string | number; message?: string };
    const safeMsg = sanitizeErrorMessage(e?.message ?? String(err)) ?? 'BigQuery query failed.';
    const availabilityState = classifyBigQueryError(e?.code, safeMsg);
    return {
      connected: availabilityState === 'retrieval_failed',
      dataRetrieved: false,
      availabilityState,
      jobId: null,
      errorMessage: safeMsg,
      dataset: {
        clusterId: mapping.clusterId,
        dateBasis: 'earliest_priority_year',
        sourceDataset: `Google Patents Public Data (${BIGQUERY_PATENTS_TABLE})`,
        extractionDate: retrievalDate,
        coveragePeriod: { startYear, endYear },
        cpcIpcClassification: [...built.validatedCpcCodes, ...built.validatedIpcCodes],
        series: [],
        dataLimitations: [`BigQuery query failed (${availabilityState}): ${safeMsg}`],
        sourceId: 'SRC-BQ-PATENTS',
        sourceMode: 'unavailable',
        coverage: `${startYear}–${endYear} (Unavailable — query failed)`,
        retrievalDate,
        evidenceIds: [],
        epistemicCategory: 'missing_evidence',
        overlapDisclosure: overlapDisclosure ?? null,
        measurementUnit: 'deduplicated_patent_families',
        unavailableReason: safeMsg,
      },
    };
  }
}
