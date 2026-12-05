import { useInvestigation } from '../state/InvestigationContext';
import type { ScreenId } from '../types/foresight';

interface TopNavBarProps {
  onOpenSources: () => void;
}

const NAV_ITEMS: Array<{ id: ScreenId; label: string; ariaLabel: string }> = [
  { id: 'S01', label: 'Discover', ariaLabel: 'Discover (S01 Welcome Screener)' },
  { id: 'S02', label: 'Analyse', ariaLabel: 'Analyse (S02 Technology Analysis)' },
  { id: 'S03', label: 'Insights', ariaLabel: 'Insights (S03 Opportunity Insights)' },
];

export function TopNavBar({ onOpenSources }: TopNavBarProps) {
  const { state, dispatch, isLiveMode, setDataMode, resetInvestigation } =
    useInvestigation();

  return (
    <header className="sticky top-0 z-30 border-b border-[#303034]/80 bg-[#09090B]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-4 px-6">
        <button
          type="button"
          onClick={() =>
            dispatch({ type: 'SET_SCREEN', screen: 'S01', targetSection: null })
          }
          className="text-[17px] font-semibold tracking-tight text-[#F5F5F7] transition-colors hover:text-[#2997FF] whitespace-nowrap shrink-0"
        >
          TechForesight
        </button>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-7 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = state.currentScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.ariaLabel}
                aria-current={isActive ? 'page' : undefined}
                onClick={() =>
                  dispatch({
                    type: 'SET_SCREEN',
                    screen: item.id,
                    targetSection: null,
                  })
                }
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#F5F5F7]'
                    : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
                }`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#2997FF]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 text-xs shrink-0">
          <div
            role="group"
            aria-label="Data source mode"
            className="inline-flex items-center rounded-full border border-[#303034] bg-[#171719] p-0.5"
          >
            <button
              type="button"
              aria-pressed={!isLiveMode}
              onClick={() => setDataMode('synthetic')}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                !isLiveMode
                  ? 'bg-[#222224] text-[#F5F5F7]'
                  : 'text-[#8E8E93] hover:text-[#F5F5F7]'
              }`}
            >
              Synthetic Demo Data
            </button>
            <button
              type="button"
              aria-pressed={isLiveMode}
              onClick={() => setDataMode('live')}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                isLiveMode
                  ? 'bg-[#0F2A44] text-[#5CB2FF]'
                  : 'text-[#8E8E93] hover:text-[#F5F5F7]'
              }`}
            >
              Live Intelligence
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSources}
            aria-label="Open Source Register and data diagnostics"
            className="font-medium text-[#A1A1A6] transition-colors hover:text-[#F5F5F7] whitespace-nowrap shrink-0"
          >
            Sources
          </button>
          <span aria-hidden="true" className="text-[#303034]">
            ·
          </span>
          <button
            type="button"
            onClick={resetInvestigation}
            className="font-medium text-[#A1A1A6] transition-colors hover:text-[#F5F5F7] whitespace-nowrap shrink-0"
          >
            Reset
          </button>
        </div>
      </div>
    </header>
  );
}
