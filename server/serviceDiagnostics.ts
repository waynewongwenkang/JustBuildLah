import type { ServiceAvailabilityState } from '../src/types/foresight';

export interface ResolvedServerRuntimeConfig {
  appEnvironment: string;
  isProductionRuntime: boolean;
  defaultDataMode: 'live' | 'synthetic';
  bigqueryProjectId: string;
  bigqueryLocation: string;
  port: number;
}

const DEFAULT_HACKATHON_PROJECT_ID = 'justbuildlah26sin-6613';
const DEFAULT_BIGQUERY_LOCATION = 'US';

/**
 * Resolves the BigQuery query processing location strictly from BIGQUERY_LOCATION
 * or BQ_LOCATION, defaulting to 'US' for patents-public-data.patents.publications.
 * Never derives location from GOOGLE_CLOUD_PROJECT or BIGQUERY_PROJECT_ID.
 */
export function resolveBigQueryLocation(
  env: Record<string, string | undefined> = process.env
): string {
  const candidate =
    env.BIGQUERY_LOCATION?.trim() || env.BQ_LOCATION?.trim() || '';
  const projectIds = new Set(
    [
      env.BIGQUERY_PROJECT_ID?.trim(),
      env.GOOGLE_CLOUD_PROJECT?.trim(),
      DEFAULT_HACKATHON_PROJECT_ID,
    ].filter(Boolean)
  );
  if (!candidate || projectIds.has(candidate)) {
    return DEFAULT_BIGQUERY_LOCATION;
  }
  return candidate;
}

/**
 * Resolves configurable server runtime settings from environment variables.
 * Never hardcodes an AI Studio sandbox project or any credential/secret.
 * Service availability is ALWAYS verified live — never assumed solely from appEnvironment.
 */
export function resolveServerRuntimeConfig(
  env: Record<string, string | undefined> = process.env
): ResolvedServerRuntimeConfig {
  const isDevServer = env.NODE_ENV === 'development';
  const isAiStudioPreviewHost = Boolean(
    env.APP_URL?.includes('ais-dev-') || env.APP_URL?.includes('ais-pre-')
  );
  const isCloudRun =
    Boolean(env.K_SERVICE?.trim()) && !isDevServer && !isAiStudioPreviewHost;
  const explicitAppEnv = env.APP_ENV?.trim();
  const isProductionRuntime =
    !isDevServer &&
    (env.NODE_ENV === 'production' ||
      isCloudRun ||
      explicitAppEnv === 'production' ||
      explicitAppEnv === 'cloud-run-production');

  const appEnvironment =
    explicitAppEnv ||
    (isCloudRun
      ? 'cloud-run-production'
      : env.NODE_ENV === 'production'
        ? 'production'
        : 'ai-studio-preview');

  const rawDataMode = (env.DATA_MODE || 'live').trim().toLowerCase();
  const defaultDataMode: 'live' | 'synthetic' =
    rawDataMode === 'synthetic' ? 'synthetic' : 'live';

  const bigqueryProjectId =
    env.BIGQUERY_PROJECT_ID?.trim() ||
    env.GOOGLE_CLOUD_PROJECT?.trim() ||
    DEFAULT_HACKATHON_PROJECT_ID;

  const bigqueryLocation = resolveBigQueryLocation(env);

  const parsedPort = Number(env.PORT || 3000);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;

  return {
    appEnvironment,
    isProductionRuntime,
    defaultDataMode,
    bigqueryProjectId,
    bigqueryLocation,
    port,
  };
}

/**
 * Strips any accidental API keys, OAuth tokens, bearer headers, private key material,
 * or credential file paths before surfacing an error message in browser diagnostics.
 */
export function sanitizeErrorMessage(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let clean = raw
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/ya29\.[0-9A-Za-z\-_.]+/g, '[REDACTED_ACCESS_TOKEN]')
    .replace(/Bearer\s+[0-9A-Za-z\-_.~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/-----BEGIN [A-Z ]+PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
    .replace(/(?:api[_-]?key|token|secret|password)\s*[:=]\s*['"]?[^\s'",;]+['"]?/gi, '[REDACTED_CREDENTIAL]')
    .replace(/\/[^\s]+\.json\b/g, '[REDACTED_KEY_PATH]')
    .replace(/\s+/g, ' ')
    .trim();

  if (clean.length > 420) {
    clean = `${clean.slice(0, 417)}...`;
  }
  return clean || null;
}

/**
 * Classifies BigQuery SDK / GCP errors into explicit P05R3 ServiceAvailabilityState values.
 */
export function classifyBigQueryError(
  errorCode: string | number | null | undefined,
  errorMessage: string | null | undefined
): ServiceAvailabilityState {
  const msg = (errorMessage ?? '').toLowerCase();
  const code = String(errorCode ?? '').toUpperCase();

  if (
    msg.includes('could not load the default credentials') ||
    msg.includes('unable to detect a project id') ||
    msg.includes('unauthenticated') ||
    msg.includes('invalid_grant') ||
    code === '401'
  ) {
    return 'not_configured';
  }

  if (
    msg.includes('has not been used in project') ||
    msg.includes('api is disabled') ||
    msg.includes('is disabled') ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound') ||
    msg.includes('etimedout') ||
    msg.includes('service unavailable') ||
    code === '503'
  ) {
    return 'api_unavailable';
  }

  if (
    msg.includes('access denied') ||
    msg.includes('permission') ||
    msg.includes('forbidden') ||
    msg.includes('does not have bigquery') ||
    code === '403'
  ) {
    return 'permission_denied';
  }

  return 'retrieval_failed';
}

export const SERVICE_AVAILABILITY_LABELS: Record<ServiceAvailabilityState, string> = {
  not_configured: 'Not configured',
  checking_connectivity: 'Checking connectivity',
  connected: 'Connected',
  retrieving_data: 'Retrieving data',
  live_data_retrieved: 'Live data retrieved',
  cached_real_data_available: 'Cached real data available',
  permission_denied: 'Permission denied',
  api_unavailable: 'API unavailable',
  retrieval_failed: 'Retrieval failed',
};
