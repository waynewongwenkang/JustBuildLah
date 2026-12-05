import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useInvestigation } from '../state/InvestigationContext';

interface SourceRegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const EPISTEMIC_CATEGORIES = [
  {
    name: 'Synthetic Demo Data',
    meaning:
      'Invented seed records for P00–P04 architecture validation; not real patent or market evidence.',
  },
  {
    name: 'Observed Factual Data',
    meaning:
      'Reserved for live BigQuery / WIPO priority-year family counts and verified CPC classifications (planned P05).',
  },
  {
    name: 'Commercial Evidence',
    meaning:
      'Demand drivers and adoption barriers; synthetic statements in P00, live grounded sources in P05.',
  },
  {
    name: 'AI Interpretation',
    meaning:
      'Structured pre-disclosure research hypotheses and gap framing; never an investment recommendation.',
  },
  {
    name: 'Modelled Projection',
    meaning:
      'Strictly conditional statistical models (such as S-curve validation) gated by completeness and goodness-of-fit.',
  },
  {
    name: 'Missing / Insufficient Evidence',
    meaning:
      'Explicitly disclosed analytical blind spots, publication lag exclusions, and unverified benchmarks.',
  },
];

export function SourceRegisterModal({
  isOpen,
  onClose,
}: SourceRegisterModalProps) {
  const { sourceRegister, sourceRegisterDisclaimer } = useInvestigation();

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="source-register-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 sm:p-6"
    >
      <div className="max-h-[85vh] w-full max-w-4xl overflow-y-auto rounded-[20px] border border-[#303034] bg-[#171719] p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#303034] pb-5">
          <div>
            <p className="text-xs font-medium text-[#E5B567]">
              Synthetic Demo Data · Epistemic Governance
            </p>
            <h2
              id="source-register-title"
              className="mt-1 text-[24px] font-semibold tracking-tight text-[#F5F5F7]"
            >
              Source Register & Epistemic Boundaries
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

        <div className="mt-6 rounded-[16px] bg-[#222224] p-4 text-sm text-[#F5F5F7]">
          <p className="font-medium text-[#E5B567]">Epistemic Notice</p>
          <p className="mt-1 text-[#A1A1A6]">{sourceRegisterDisclaimer}</p>
        </div>

        <div className="mt-8">
          <h3 className="text-base font-semibold text-[#F5F5F7]">
            Planned Integrations (P05–P06 Architecture)
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#303034] text-xs font-medium text-[#A1A1A6]">
                  <th className="py-2.5 pr-4">Source ID</th>
                  <th className="py-2.5 pr-4">Source & Role</th>
                  <th className="py-2.5 pr-4">Phase</th>
                  <th className="py-2.5 pr-4">Mode in P00</th>
                  <th className="py-2.5">Epistemic Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#303034]">
                {sourceRegister.map((entry) => (
                  <tr key={entry.sourceId} className="align-top">
                    <td className="py-3 pr-4 font-mono text-xs text-[#F5F5F7] whitespace-nowrap">
                      {entry.sourceId}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-[#F5F5F7]">{entry.name}</p>
                      <p className="mt-0.5 text-xs text-[#A1A1A6]">{entry.role}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#A1A1A6] whitespace-nowrap">
                      {entry.plannedIntegrationPhase}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#A1A1A6] whitespace-nowrap">
                      {entry.sourceMode === 'synthetic' ? 'Active (Synthetic)' : 'Unavailable'}
                    </td>
                    <td className="py-3 text-xs text-[#A1A1A6]">
                      {entry.epistemicNote}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-8 border-t border-[#303034] pt-6">
          <h3 className="text-base font-semibold text-[#F5F5F7]">
            Information Classification Taxonomy
          </h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {EPISTEMIC_CATEGORIES.map((cat) => (
              <div key={cat.name} className="rounded-[12px] bg-[#222224] p-4">
                <p className="text-sm font-medium text-[#F5F5F7]">{cat.name}</p>
                <p className="mt-1 text-xs leading-relaxed text-[#A1A1A6]">
                  {cat.meaning}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
