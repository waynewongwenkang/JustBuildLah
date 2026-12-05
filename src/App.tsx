import { useEffect, useState } from 'react';
import { SourceRegisterModal } from './components/SourceRegisterModal';
import { TopNavBar } from './components/TopNavBar';
import { S01Screener } from './screens/S01Screener';
import { S02Analysis } from './screens/S02Analysis';
import { S03Insights } from './screens/S03Insights';
import { InvestigationProvider, useInvestigation } from './state/InvestigationContext';

function TechForesightShell() {
  const { state } = useInvestigation();
  const [isSourcesOpen, setIsSourcesOpen] = useState(false);

  useEffect(() => {
    if (!state.targetSection) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [state.currentScreen, state.targetSection]);

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F5F5F7]">
      <TopNavBar onOpenSources={() => setIsSourcesOpen(true)} />

      <main className="mx-auto max-w-[1200px] px-6 py-7 sm:py-8">
        {state.currentScreen === 'S01' && <S01Screener />}
        {state.currentScreen === 'S02' && <S02Analysis />}
        {state.currentScreen === 'S03' && <S03Insights />}
      </main>

      <footer className="mx-auto max-w-[1200px] border-t border-[#303034]/80 px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#8E8E93]">
          <p>TechForesight · Synthetic Demo Data</p>
          <div className="flex flex-wrap items-center gap-3">
            <span>Illustrative data only · Not a validated assessment</span>
            <span aria-hidden="true" className="text-[#303034]">
              ·
            </span>
            <button
              type="button"
              onClick={() => setIsSourcesOpen(true)}
              className="text-[#A1A1A6] hover:text-[#F5F5F7] hover:underline"
            >
              Source register
            </button>
          </div>
        </div>
      </footer>

      <SourceRegisterModal
        isOpen={isSourcesOpen}
        onClose={() => setIsSourcesOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <InvestigationProvider>
      <TechForesightShell />
    </InvestigationProvider>
  );
}
