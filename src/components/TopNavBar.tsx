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
  const { state, dispatch } = useInvestigation();

  return (
    <header className="sticky top-0 z-30 border-b border-[#303034]/80 bg-[#09090B]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-8 px-6">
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
          className="flex items-center gap-8 overflow-x-auto"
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
          <button
            type="button"
            onClick={onOpenSources}
            aria-label="Synthetic Demo Data notice and source register"
            className="font-medium text-[#A1A1A6] transition-colors hover:text-[#F5F5F7] whitespace-nowrap shrink-0"
          >
            Synthetic Demo Data
          </button>
          <span aria-hidden="true" className="text-[#303034]">
            ·
          </span>
          <button
            type="button"
            onClick={() => dispatch({ type: 'RESET_FILTERS' })}
            className="font-medium text-[#A1A1A6] transition-colors hover:text-[#F5F5F7] whitespace-nowrap shrink-0"
          >
            Reset
          </button>
        </div>
      </div>
    </header>
  );
}
