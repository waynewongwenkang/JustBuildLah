import { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, Upload, X } from 'lucide-react';
import { deriveCurrentDataProvenanceLabel } from '../engine/liveOrchestration';
import { useInvestigation } from '../state/InvestigationContext';
import type { ServiceAvailabilityState, SourceMode } from '../types/foresight';

interface SourceRegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SOURCE_MODE_DISPLAY: Record<SourceMode, { label: string; color: string }> = {
  live: { label: 'Live retrieved / ready', color: '#74D99F' },
  cached_real: { label: 'Cached real data', color: '#74D99F' },
  reference: { label: 'Reference dataset', color: '#5CB2FF' },
  imported: { label: 'Imported dataset', color: '#74D99F' },
  synthetic: { label: 'Synthetic demonstration', color: '#E5B567' },
  unavailable: { label: 'Unavailable', color: '#8E8E93' },
};

const AVAILABILITY_DISPLAY: Record<
  ServiceAvailabilityState,
  { label: string; color: string }
> = {
  not_configured: { label: 'Not configured', color: '#8E8E93' },
  checking_connectivity: { label: 'Checking connectivity', color: '#5CB2FF' },
  connected: { label: 'Connected', color: '#74D99F' },
  retrieving_data: { label: 'Retrieving data', color: '#5CB2FF' },
  live_data_retrieved: { label: 'Live data retrieved', color: '#74D99F' },
  cached_real_data_available: { label: 'Cached real data available', color: '#74D99F' },
  permission_denied: { label: 'Permission denied', color: '#FF6961' },
  api_unavailable: { label: 'API unavailable', color: '#E5B567' },
  retrieval_failed: { label: 'Retrieval failed', color: '#FF6961' },
};

export function SourceRegisterModal({
  isOpen,
  onClose,
}: SourceRegisterModalProps) {
  const {
    isLiveMode,
    setDataMode,
    sourceRegister,
    sourceRegisterDisclaimer,
    bigqueryReport,
    runtimeDiagnostics,
    liveSearchMeta,
    wipoImported,
    ds01PdfCache,
    isRefreshingDs01Cache,
    isTestingBigQuery,
    refreshLiveSourcesStatus,
    testBigQueryConnection,
    importWipoFallback,
    refreshDs01Cache,
  } = useInvestigation();

  const [uploadFeedback, setUploadFeedback] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    void refreshLiveSourcesStatus(false);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, refreshLiveSourcesStatus]);

  if (!isOpen) return null;

  async function handleWipoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadFeedback(null);
    try {
      const ds = await importWipoFallback(file);
      setUploadFeedback(
        `Imported "${ds.fileName}" (${ds.fields.length} field(s), years ${ds.coverageYears[0]}–${ds.coverageYears[ds.coverageYears.length - 1]}, unit: ${ds.measurementUnit}).`
      );
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : String(err));
    } finally {
      e.target.value = '';
    }
  }

  async function handleRefreshDs01Cache() {
    setUploadError(null);
    setUploadFeedback(null);
    try {
      const meta = await refreshDs01Cache();
      if (meta.status === 'cached') {
        setUploadFeedback(
          `DS01 Megatrend Map 2025 PDF cache refreshed (${formatByteSize(meta.byteSize)}, sha256:${meta.sha256}).`
        );
      } else {
        setUploadError(
          meta.error ?? 'Unable to refresh DS01 PDF; structured reference taxonomy remains active.'
        );
      }
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : String(err));
    }
  }

  function formatByteSize(bytes: number | null): string {
    if (bytes == null || !Number.isFinite(bytes)) return '—';
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="source-register-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 sm:p-6"
    >
      <div className="max-h-[88vh] w-full max-w-5xl overflow-y-auto rounded-[20px] border border-[#303034] bg-[#171719] p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#303034] pb-5">
          <div>
            <p className="text-xs font-medium text-[#5CB2FF]">
              {isLiveMode ? 'Live Intelligence Mode' : 'Synthetic Demo Data'} ·
              Authoritative Source Registry (DS01–DS09)
            </p>
            <h2
              id="source-register-title"
              className="mt-1 text-[24px] font-semibold tracking-tight text-[#F5F5F7]"
            >
              Source Register, Connectivity & Fallback Imports
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close source register"
            className="rounded-lg border border-[#303034] bg-[#222224] p-2 text-[#A1A1A6] transition-colors hover:text-[#F5F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher & Epistemic Notice */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[16px] bg-[#222224] p-4">
          <div className="max-w-2xl text-xs leading-relaxed text-[#A1A1A6]">
            <p className="font-medium text-[#E5B567]">Epistemic Boundary Notice</p>
            <p className="mt-1">{sourceRegisterDisclaimer}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDataMode('synthetic')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                !isLiveMode
                  ? 'bg-[#303034] text-[#F5F5F7]'
                  : 'border border-[#303034] text-[#A1A1A6] hover:text-[#F5F5F7]'
              }`}
            >
              Use Synthetic Demo
            </button>
            <button
              type="button"
              onClick={() => setDataMode('live')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                isLiveMode
                  ? 'bg-[#2997FF] text-white'
                  : 'border border-[#303034] text-[#A1A1A6] hover:text-[#F5F5F7]'
              }`}
            >
              Use Live Intelligence
            </button>
          </div>
        </div>

        {/* P05R3 Section 8 — Runtime & Service Diagnostics Panel */}
        {(() => {
          const bqState: ServiceAvailabilityState = isTestingBigQuery
            ? 'checking_connectivity'
            : runtimeDiagnostics?.bigqueryAvailabilityState ??
              bigqueryReport?.availabilityState ??
              'not_configured';
          const bqMeta = AVAILABILITY_DISPLAY[bqState];
          const geminiState: ServiceAvailabilityState =
            runtimeDiagnostics?.geminiAvailabilityState ?? 'not_configured';
          const geminiMeta = AVAILABILITY_DISPLAY[geminiState];
          const groundingState: ServiceAvailabilityState =
            runtimeDiagnostics?.searchGroundingAvailabilityState ?? 'not_configured';
          const groundingMeta = AVAILABILITY_DISPLAY[groundingState];
          const currentProvenance = deriveCurrentDataProvenanceLabel({
            isLiveMode,
            bigqueryAvailabilityState: bqState,
            hasLiveCachedSearch: Boolean(liveSearchMeta.cached),
            hasLiveSearchData: Boolean(liveSearchMeta.activeQuery),
          });
          const lastRetrieval =
            runtimeDiagnostics?.lastSuccessfulBigQueryRetrievalAt ??
            bigqueryReport?.lastSuccessfulRetrievalAt ??
            null;
          const lastJobId =
            runtimeDiagnostics?.lastSuccessfulBigQueryJobId ??
            bigqueryReport?.lastSuccessfulJobId ??
            null;
          const sanitizedError =
            runtimeDiagnostics?.lastSanitizedError ??
            bigqueryReport?.errorMessage ??
            null;

          return (
            <div className="mt-6 rounded-[16px] border border-[#303034] bg-[#0F0F12] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#303034]/70 pb-3.5">
                <div>
                  <p className="text-xs font-semibold text-[#F5F5F7]">
                    Runtime &amp; Service Diagnostics (AI Studio Preview / Cloud Run)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#8E8E93]">
                    Service availability is verified live — credentials and secrets are never exposed to the browser.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isTestingBigQuery}
                  onClick={() => void testBigQueryConnection()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#303034] bg-[#222224] px-3.5 py-1.5 text-xs font-medium text-[#F5F5F7] transition-colors hover:border-[#2997FF] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isTestingBigQuery ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isTestingBigQuery ? 'Checking connectivity…' : 'Retry connection'}</span>
                </button>
              </div>

              <dl className="mt-3.5 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-[11px] text-[#8E8E93]">Application environment</dt>
                  <dd className="mt-0.5 font-mono text-[#F5F5F7]">
                    {runtimeDiagnostics?.appEnvironment ?? 'ai-studio-preview'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#8E8E93]">BigQuery execution project</dt>
                  <dd className="mt-0.5 font-mono text-[#F5F5F7]">
                    {runtimeDiagnostics?.bigqueryExecutionProject ??
                      bigqueryReport?.projectId ??
                      'Runtime ADC'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#8E8E93]">BigQuery query location</dt>
                  <dd className="mt-0.5 font-mono text-[#F5F5F7]">
                    {runtimeDiagnostics?.bigqueryQueryLocation ??
                      bigqueryReport?.configuredLocation ??
                      'US'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#8E8E93]">Current data provenance</dt>
                  <dd className="mt-0.5 font-medium text-[#5CB2FF]">{currentProvenance}</dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[#8E8E93]">BigQuery connectivity status</dt>
                  <dd className="mt-0.5 font-medium" style={{ color: bqMeta.color }}>
                    {bqMeta.label}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#8E8E93]">Gemini API availability</dt>
                  <dd className="mt-0.5 font-medium" style={{ color: geminiMeta.color }}>
                    {geminiMeta.label}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#8E8E93]">Google Search grounding</dt>
                  <dd className="mt-0.5 font-medium" style={{ color: groundingMeta.color }}>
                    {groundingMeta.label}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#8E8E93]">Last successful BigQuery retrieval</dt>
                  <dd className="mt-0.5 text-[#F5F5F7] tabular-nums">
                    {lastRetrieval ? (
                      <>
                        {lastRetrieval.slice(0, 19).replace('T', ' ')} UTC
                        {lastJobId ? ` (${lastJobId})` : ''}
                      </>
                    ) : (
                      <span className="text-[#8E8E93]">None yet</span>
                    )}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 border-t border-[#303034]/60 pt-3 text-[11px] text-[#A1A1A6]">
                <p>
                  Dataset source:{' '}
                  <span className="font-mono text-[#F5F5F7]">
                    {runtimeDiagnostics?.bigqueryDatasetSource ??
                      'patents-public-data.patents.publications'}
                  </span>
                  {bigqueryReport?.connectivityTestPassed && (
                    <span className="ml-2 text-[#74D99F]">
                      · SELECT 1 connectivity verified
                      {bigqueryReport.connectivityTestJobId
                        ? ` (Job ${bigqueryReport.connectivityTestJobId})`
                        : ''}
                    </span>
                  )}
                  {bigqueryReport?.dryRunBytesProcessed ? (
                    <span className="ml-2 text-[#8E8E93]">
                      · Dry-run estimate: {(bigqueryReport.dryRunBytesProcessed / 1e9).toFixed(2)} GB
                    </span>
                  ) : null}
                </p>

                {sanitizedError && !bigqueryReport?.connected && (
                  <p className="mt-1.5 text-[#E5B567]">
                    Last sanitised error: {sanitizedError}
                  </p>
                )}

                {bigqueryReport?.manualConfigurationHint && !bigqueryReport.connected && (
                  <p className="mt-1 text-[#8E8E93]">
                    Cloud Run / GCP setup: {bigqueryReport.manualConfigurationHint}
                  </p>
                )}
              </div>
            </div>
          );
        })()}

        {/* DS06 WIPO Fallback Import & DS01 Megatrend Map PDF Upload */}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-[16px] border border-[#303034] bg-[#222224]/70 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#F5F5F7]">
                  DS06 — Import WIPO IP Statistics (CSV / Excel)
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#A1A1A6]">
                  Fallback historical patent field statistics. Application or publication counts
                  are explicitly disclosed as non-equivalent to deduplicated patent families.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#303034] bg-[#171719] px-3 py-1.5 text-xs font-medium text-[#2997FF] transition-colors hover:border-[#2997FF] shrink-0">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload</span>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleWipoFileChange}
                  className="sr-only"
                  aria-label="Upload WIPO IP Statistics CSV or Excel file"
                />
              </label>
            </div>
            {wipoImported && (
              <div className="mt-3 rounded-[10px] bg-[#171719] p-3 text-[11px] text-[#A1A1A6]">
                <p className="font-medium text-[#74D99F]">
                  Imported: {wipoImported.fileName} ({wipoImported.fields.length} field(s))
                </p>
                <p className="mt-1 text-[#E5B567]">{wipoImported.unitWarning}</p>
                <p className="mt-1">{wipoImported.granularityWarning}</p>
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between rounded-[16px] border border-[#303034] bg-[#222224]/70 p-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#F5F5F7]">
                  DS01 — Zukunftsinstitut Megatrend Map 2025 (Auto-Cached)
                </p>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor:
                        ds01PdfCache?.status === 'cached' ? '#74D99F' : '#E5B567',
                    }}
                  />
                  <span
                    style={{
                      color:
                        ds01PdfCache?.status === 'cached' ? '#74D99F' : '#E5B567',
                    }}
                  >
                    {ds01PdfCache?.status === 'cached'
                      ? 'Cached locally'
                      : 'Structured reference only'}
                  </span>
                </span>
              </div>

              {ds01PdfCache?.status === 'cached' ? (
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#8E8E93] tabular-nums">
                  {formatByteSize(ds01PdfCache.byteSize)}
                  {ds01PdfCache.retrievedAt
                    ? ` · Retrieved ${ds01PdfCache.retrievedAt.slice(0, 19).replace('T', ' ')} UTC`
                    : ''}
                  {ds01PdfCache.sha256 ? ` · sha256:${ds01PdfCache.sha256}` : ''}
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#A1A1A6]">
                  Structured DS01 reference taxonomy remains active.
                  {ds01PdfCache?.error ? ` ${ds01PdfCache.error}` : ''}
                </p>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {ds01PdfCache?.status === 'cached' && (
                <a
                  href="/api/reference/ds01/pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-[#303034] bg-[#171719] px-3 py-1.5 text-xs font-medium text-[#2997FF] transition-colors hover:border-[#2997FF]"
                >
                  <span>View cached PDF ↗</span>
                </a>
              )}
              <button
                type="button"
                disabled={isRefreshingDs01Cache}
                onClick={() => void handleRefreshDs01Cache()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#303034] bg-[#171719] px-3 py-1.5 text-xs font-medium text-[#A1A1A6] transition-colors hover:border-[#303034] hover:text-[#F5F5F7] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isRefreshingDs01Cache ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isRefreshingDs01Cache ? 'Refreshing…' : 'Refresh cache'}</span>
              </button>
            </div>
          </div>
        </div>

        {(uploadFeedback || uploadError) && (
          <p
            className={`mt-3 text-xs ${
              uploadError ? 'text-[#FF6961]' : 'text-[#74D99F]'
            }`}
          >
            {uploadError ?? uploadFeedback}
          </p>
        )}

        {/* Authoritative DS01-DS09 Status Table */}
        <div className="mt-6">
          <h3 className="text-base font-semibold text-[#F5F5F7]">
            Authoritative Source Status Matrix
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#303034] text-[#A1A1A6]">
                  <th className="py-2.5 pr-3">Code</th>
                  <th className="py-2.5 pr-4">Source & Integration Method</th>
                  <th className="py-2.5 pr-3">State</th>
                  <th className="py-2.5 pr-4">Connection / Retrieval Status</th>
                  <th className="py-2.5">Limitations & Manual Config</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#303034]">
                {sourceRegister.map((entry) => {
                  const modeMeta = SOURCE_MODE_DISPLAY[entry.sourceMode];
                  const isExternal = /^https?:\/\//i.test(entry.plannedUrl);
                  return (
                    <tr key={entry.sourceId} className="align-top">
                      <td className="py-3 pr-3 font-mono text-[#F5F5F7] whitespace-nowrap">
                        {entry.dsCode ?? entry.sourceId}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-[#F5F5F7]">{entry.name}</span>
                          {isExternal && (
                            <a
                              href={entry.plannedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open official documentation for ${entry.name}`}
                              className="text-[#2997FF] hover:opacity-80"
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#8E8E93]">
                          {entry.integrationMethod ?? entry.role}
                        </p>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className="inline-flex items-center gap-1.5 font-medium"
                          style={{ color: modeMeta.color }}
                        >
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: modeMeta.color }}
                          />
                          {modeMeta.label}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-[#A1A1A6]">
                        <p className="text-[#F5F5F7]/90">
                          {entry.connectionStatus ?? modeMeta.label}
                        </p>
                        {entry.retrievalStatus && (
                          <p className="mt-0.5 text-[11px] text-[#8E8E93]">
                            {entry.retrievalStatus}
                          </p>
                        )}
                      </td>
                      <td className="py-3 text-[11px] text-[#A1A1A6]">
                        <p>{entry.limitations ?? entry.epistemicNote}</p>
                        {entry.manualConfigurationRequired &&
                          entry.manualConfigurationRequired !== 'None' && (
                            <p className="mt-1 text-[#E5B567]/90">
                              Config: {entry.manualConfigurationRequired}
                            </p>
                          )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
