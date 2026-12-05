import { useEffect } from 'react';
import { ArrowRight, ExternalLink, X } from 'lucide-react';
import type {
  CommercialEvidence,
  ResearchOpportunity,
  TechnologyCluster,
} from '../types/foresight';

interface EvidenceRecordModalProps {
  record: CommercialEvidence | null;
  cluster: TechnologyCluster | null;
  linkedOpportunities: ResearchOpportunity[];
  onClose: () => void;
  onInspectOpportunity: (opportunityId: string) => void;
}

const KIND_DISPLAY: Record<
  CommercialEvidence['kind'],
  { label: string; color: string }
> = {
  Need: { label: 'Market need', color: '#74D99F' },
  Demand: { label: 'Demand signal', color: '#74D99F' },
  Barrier: { label: 'Barrier', color: '#E5B567' },
};

function isSafeExternalUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function EvidenceRecordModal({
  record,
  cluster,
  linkedOpportunities,
  onClose,
  onInspectOpportunity,
}: EvidenceRecordModalProps) {
  useEffect(() => {
    if (!record) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [record, onClose]);

  if (!record) return null;

  const kindMeta = KIND_DISPLAY[record.kind];
  const isSynthetic = record.sourceMode === 'synthetic';
  const hasSafeUrl = !isSynthetic && isSafeExternalUrl(record.sourceUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-record-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 sm:p-6"
    >
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-[20px] border border-[#303034] bg-[#171719] p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#303034] pb-4">
          <div>
            <p className="text-xs font-medium" style={{ color: kindMeta.color }}>
              {kindMeta.label} · {record.id} ·{' '}
              {isSynthetic
                ? 'Local Synthetic Record'
                : record.sourceMode === 'cached_real'
                  ? 'Cached Grounded Source (DS07)'
                  : 'Live Grounded Source (DS07)'}
            </p>
            <h2
              id="evidence-record-title"
              className="mt-1.5 text-[22px] font-semibold tracking-tight text-[#F5F5F7]"
            >
              {record.statement.charAt(0).toUpperCase() +
                record.statement.slice(1)}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close commercial evidence record"
            className="rounded-lg border border-[#303034] bg-[#222224] p-2 text-[#A1A1A6] transition-colors hover:text-[#F5F5F7]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {!isSynthetic && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#A1A1A6]">
              <span>
                Direction:{' '}
                <strong
                  className={
                    record.direction === 'contradictory'
                      ? 'text-[#FF6961]'
                      : 'text-[#74D99F]'
                  }
                >
                  {record.direction === 'contradictory'
                    ? 'Contradictory / Cautionary'
                    : 'Supporting'}
                </strong>
              </span>
              <span aria-hidden="true" className="text-[#303034]">
                ·
              </span>
              <span>
                Signal basis:{' '}
                <strong className="text-[#F5F5F7]">
                  {record.evidenceBasis === 'indirect_proxy'
                    ? 'Indirect proxy (R&D / pilot)'
                    : record.evidenceBasis === 'barrier'
                      ? 'Adoption barrier (never counted as positive demand)'
                      : 'Direct commercial demand'}
                </strong>
              </span>
            </div>
          )}

          <div className="rounded-[14px] bg-[#222224] p-4">
            <p className="text-xs font-medium text-[#A1A1A6]">
              Commercial implication
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#F5F5F7]">
              {record.implicationNote}
            </p>
          </div>

          <div className="rounded-[14px] bg-[#222224] p-4">
            <p className="text-xs font-medium text-[#E5B567]">
              Explicit information gap
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1A6]">
              {record.informationGap}
            </p>
          </div>

          {record.evidenceLimitations && (
            <div className="rounded-[14px] bg-[#222224] p-4">
              <p className="text-xs font-medium text-[#A1A1A6]">
                Evidence limitations
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1A6]">
                {record.evidenceLimitations}
              </p>
            </div>
          )}

          {hasSafeUrl && (
            <div className="rounded-[14px] border border-[#2997FF]/35 bg-[#0E243B]/40 p-4">
              <p className="text-xs font-medium text-[#5CB2FF]">
                Verified Grounded Source Reference
              </p>
              <p className="mt-1 text-sm font-medium text-[#F5F5F7]">
                {record.sourceTitle || record.sourceOrganization || 'External source'}
              </p>
              {record.sourceOrganization && (
                <p className="mt-0.5 text-xs text-[#A1A1A6]">
                  Organisation: {record.sourceOrganization}
                  {record.publicationDate ? ` · Published ${record.publicationDate}` : ''}
                </p>
              )}
              <a
                href={record.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#2997FF] hover:underline break-all"
              >
                <span>{record.sourceUrl}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            </div>
          )}

          <dl className="grid gap-3 rounded-[14px] bg-[#222224] p-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-[#8E8E93]">Record ID & Cluster</dt>
              <dd className="mt-0.5 font-mono text-[#F5F5F7]">
                {record.id} · {record.clusterId}
                {cluster ? ` (${cluster.name})` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-[#8E8E93]">Source ID & Mode</dt>
              <dd className="mt-0.5 font-mono text-[#F5F5F7]">
                {record.sourceId} · {record.sourceMode}
              </dd>
            </div>
            <div>
              <dt className="text-[#8E8E93]">Coverage</dt>
              <dd className="mt-0.5 text-[#F5F5F7]">{record.coverage}</dd>
            </div>
            <div>
              <dt className="text-[#8E8E93]">Retrieval Date</dt>
              <dd className="mt-0.5 tabular-nums text-[#F5F5F7]">
                {record.retrievalDate}
              </dd>
            </div>
          </dl>

          {linkedOpportunities.length > 0 && (
            <div className="border-t border-[#303034] pt-4">
              <p className="text-xs font-medium text-[#A1A1A6]">
                Referenced by Research Opportunities ({linkedOpportunities.length})
              </p>
              <div className="mt-2.5 space-y-2">
                {linkedOpportunities.map((opp) => (
                  <button
                    key={opp.id}
                    type="button"
                    onClick={() => onInspectOpportunity(opp.id)}
                    className="flex w-full items-center justify-between rounded-[12px] bg-[#222224] px-4 py-2.5 text-left text-sm text-[#F5F5F7] transition-colors hover:bg-[#2A2A2E]"
                  >
                    <span>
                      <span className="font-mono text-xs text-[#2997FF]">
                        {opp.id}
                      </span>{' '}
                      · {opp.title}
                    </span>
                    <ArrowRight
                      className="h-4 w-4 text-[#2997FF]"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="text-xs text-[#8E8E93]">
            {isSynthetic
              ? 'Local synthetic demonstration record only — no external URL is fabricated. Date range changes on S02 do not filter commercial evidence.'
              : 'Source URL resolved strictly from Google Search grounding metadata (DS07). Date range changes on S02 do not filter commercial evidence.'}
          </p>
        </div>
      </div>
    </div>
  );
}
