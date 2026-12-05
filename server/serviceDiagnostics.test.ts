import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyBigQueryError,
  resolveBigQueryLocation,
  resolveServerRuntimeConfig,
  sanitizeErrorMessage,
} from './serviceDiagnostics';
import {
  probeBigQueryConnectivity,
  queryClusterPatentsFromBigQuery,
  resetBigQueryDiagnosticsForTests,
  type BigQueryClientLike,
} from './bigqueryService';
import type { TechnologyClassificationMapping } from '../src/types/foresight';

const SAMPLE_MAPPING: TechnologyClassificationMapping = {
  domainId: 'LIVE-TD-WATER',
  domainName: 'Water treatment',
  clusterId: 'LIVE-TC-WATER-MEMB',
  clusterName: 'Advanced membrane materials',
  cpcCodes: ['B01D67/', 'B01D69/', 'B01D71/'],
  ipcCodes: ['B01D67/'],
  searchKeywords: ['membrane'],
  exclusionKeywords: ['battery'],
  classificationReference: 'CPC B01D67/, B01D69/, B01D71/',
  mappingMethodology: 'Curated blueprint',
  mappingConfidence: 'High',
  mappingLimitations: 'Broad CPC groups.',
};

test('resolveServerRuntimeConfig supports BIGQUERY_PROJECT_ID, BIGQUERY_LOCATION, BQ_LOCATION, APP_ENV, and Cloud Run PORT', () => {
  const prod = resolveServerRuntimeConfig({
    BIGQUERY_PROJECT_ID: 'hackathon-prod-project',
    BIGQUERY_LOCATION: 'EU',
    APP_ENV: 'cloud-run-production',
    K_SERVICE: 'techforesight',
    PORT: '8080',
  });
  assert.equal(prod.bigqueryProjectId, 'hackathon-prod-project');
  assert.equal(prod.bigqueryLocation, 'EU');
  assert.equal(prod.appEnvironment, 'cloud-run-production');
  assert.equal(prod.isProductionRuntime, true);
  assert.equal(prod.port, 8080);

  const bqLocFallback = resolveServerRuntimeConfig({
    GOOGLE_CLOUD_PROJECT: 'justbuildlah26sin-6613',
    BQ_LOCATION: 'US',
  });
  assert.equal(bqLocFallback.bigqueryProjectId, 'justbuildlah26sin-6613');
  assert.equal(bqLocFallback.bigqueryLocation, 'US');

  const strictDefaultUs = resolveServerRuntimeConfig({
    GOOGLE_CLOUD_PROJECT: 'justbuildlah26sin-6613',
    BIGQUERY_PROJECT_ID: 'justbuildlah26sin-6613',
  });
  assert.equal(strictDefaultUs.bigqueryLocation, 'US');

  assert.equal(
    resolveBigQueryLocation({
      BIGQUERY_PROJECT_ID: 'justbuildlah26sin-6613',
      GOOGLE_CLOUD_PROJECT: 'justbuildlah26sin-6613',
      BIGQUERY_LOCATION: 'justbuildlah26sin-6613',
    }),
    'US'
  );

  const preview = resolveServerRuntimeConfig({});
  assert.equal(preview.appEnvironment, 'ai-studio-preview');
  assert.equal(preview.isProductionRuntime, false);
  assert.equal(preview.defaultDataMode, 'live');
  assert.equal(preview.bigqueryLocation, 'US');
  assert.equal(preview.port, 3000);

  const explicitSynthetic = resolveServerRuntimeConfig({ DATA_MODE: 'synthetic' });
  assert.equal(explicitSynthetic.defaultDataMode, 'synthetic');

  const aiStudioSandbox = resolveServerRuntimeConfig({
    NODE_ENV: 'development',
    K_SERVICE: 'ais-sandbox-svc',
    APP_URL: 'https://ais-dev-example.asia-northeast1.run.app',
  });
  assert.equal(aiStudioSandbox.appEnvironment, 'ai-studio-preview');
  assert.equal(aiStudioSandbox.isProductionRuntime, false);
  assert.equal(aiStudioSandbox.defaultDataMode, 'live');
});

test('sanitizeErrorMessage redacts API keys, bearer tokens, private keys, and JSON key paths', () => {
  const dirty =
    'Auth failed with key AIzaSyD1234567890ABCDEFGHIJKLMNOPQRS and Bearer eyJhbGciOi.secret.sig using /etc/secrets/sa-key.json';
  const clean = sanitizeErrorMessage(dirty);
  assert.ok(clean);
  assert.equal(clean.includes('AIzaSyD'), false);
  assert.equal(clean.includes('eyJhbGciOi'), false);
  assert.equal(clean.includes('sa-key.json'), false);
  assert.ok(clean.includes('[REDACTED_API_KEY]'));
  assert.ok(clean.includes('[REDACTED_KEY_PATH]'));
});

test('classifyBigQueryError maps missing credentials, disabled API, permission denied, and query failures accurately', () => {
  assert.equal(
    classifyBigQueryError(401, 'Could not load the default credentials'),
    'not_configured'
  );
  assert.equal(
    classifyBigQueryError(403, 'BigQuery API has not been used in project 123 before or it is disabled'),
    'api_unavailable'
  );
  assert.equal(
    classifyBigQueryError(403, 'Access Denied: User does not have bigquery.jobs.create permission'),
    'permission_denied'
  );
  assert.equal(
    classifyBigQueryError(500, 'Internal query execution timeout'),
    'retrieval_failed'
  );
});

test('[Stage A Controlled Mock] BigQuery permission denied returns Unavailable and never fabricates zero patent counts', async () => {
  resetBigQueryDiagnosticsForTests();
  const mockDeniedClient: BigQueryClientLike = {
    getProjectId: async () => 'justbuildlah26sin-6613',
    dataset: () => ({
      table: () => ({
        getMetadata: async () => {
          const err = new Error(
            'Access Denied: User does not have bigquery.jobs.create permission in project justbuildlah26sin-6613'
          ) as Error & { code?: number };
          err.code = 403;
          throw err;
        },
      }),
    }),
    createQueryJob: async () => {
      throw new Error('Should not execute query when metadata fails');
    },
    query: async () => [[]],
  };

  const result = await queryClusterPatentsFromBigQuery(
    SAMPLE_MAPPING,
    2011,
    2025,
    null,
    mockDeniedClient
  );
  assert.equal(result.connected, false);
  assert.equal(result.dataRetrieved, false);
  assert.equal(result.availabilityState, 'permission_denied');
  assert.equal(result.dataset.sourceMode, 'unavailable');
  assert.equal(result.dataset.series.length, 0);
});

test('[Stage A Controlled Mock] BigQuery missing credentials classifies as not_configured', async () => {
  resetBigQueryDiagnosticsForTests();
  const mockNoCredsClient: BigQueryClientLike = {
    getProjectId: async () => {
      throw new Error('Could not load the default credentials');
    },
    dataset: () => ({
      table: () => ({
        getMetadata: async () => {
          throw new Error('Could not load the default credentials');
        },
      }),
    }),
    createQueryJob: async () => {
      throw new Error('Could not load the default credentials');
    },
    query: async () => [[]],
  };

  const report = await probeBigQueryConnectivity(true, mockNoCredsClient);
  assert.equal(report.connected, false);
  assert.equal(report.availabilityState, 'not_configured');
  assert.ok(report.manualConfigurationHint?.includes('Application Default Credentials'));
});

test('[Stage A Controlled Mock] BigQuery authorized execution passes SELECT 1 and retrieves patent family counts with job ID', async () => {
  resetBigQueryDiagnosticsForTests();
  const seenLocations: string[] = [];

  const mockAuthorizedClient: BigQueryClientLike = {
    getProjectId: async () => 'justbuildlah26sin-6613',
    dataset: () => ({
      table: () => ({
        getMetadata: async () => [
          {
            location: 'US',
            lastModifiedTime: String(Date.parse('2026-11-01T00:00:00Z')),
            numRows: '150000000',
            schema: {
              fields: [
                { name: 'publication_number' },
                { name: 'family_id' },
                { name: 'priority_date' },
                { name: 'cpc' },
              ],
            },
          },
        ],
      }),
    }),
    createQueryJob: async (opts) => {
      if (opts.location) seenLocations.push(opts.location);
      if (opts.query.includes('connectivity_test')) {
        return [
          {
            id: 'job-conn-select-1',
            getQueryResults: async () => [[{ connectivity_test: 1 }]],
          },
        ];
      }
      if (opts.dryRun) {
        return [
          {
            id: 'job-dryrun-1',
            metadata: { statistics: { totalBytesProcessed: '1250000000' } },
          },
        ];
      }
      return [
        {
          id: 'job-patents-2026',
          getQueryResults: async () => [
            [
              { priority_year: 2020, patent_family_count: 410 },
              { priority_year: 2021, patent_family_count: 495 },
              { priority_year: 2022, patent_family_count: 580 },
            ],
          ],
        },
      ];
    },
    query: async (opts) => {
      if (opts.location) seenLocations.push(opts.location);
      return [
        [
          {
            publication_number: 'US-20230001234-A1',
            family_id: 'FAM-101',
            priority_date: '20220315',
            country_code: 'US',
            title_en: 'Low-fouling thin-film nanocomposite membrane',
            assignees: ['Example Water Corp'],
          },
        ],
      ];
    },
  };

  const probe = await probeBigQueryConnectivity(true, mockAuthorizedClient);
  assert.equal(probe.connected, true);
  assert.equal(probe.connectivityTestPassed, true);
  assert.equal(probe.connectivityTestJobId, 'job-conn-select-1');
  assert.equal(probe.availabilityState, 'connected');

  const queryRes = await queryClusterPatentsFromBigQuery(
    SAMPLE_MAPPING,
    2011,
    2025,
    'Overlap note',
    mockAuthorizedClient
  );
  assert.equal(queryRes.connected, true);
  assert.equal(queryRes.dataRetrieved, true);
  assert.equal(queryRes.availabilityState, 'live_data_retrieved');
  assert.equal(queryRes.jobId, 'job-patents-2026');
  assert.equal(queryRes.dataset.series.length, 3);
  assert.equal(queryRes.dataset.representativePublications?.length, 1);
  assert.ok(seenLocations.every((loc) => loc === 'US'));
});
