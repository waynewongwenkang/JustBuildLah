import { useInvestigation } from '../state/InvestigationContext';

interface ClusterEmptyPromptProps {
  screenLabel: string;
}

export function ClusterEmptyPrompt({ screenLabel }: ClusterEmptyPromptProps) {
  const { state, dispatch, domains, clusters, activeMegatrend, activeDomain } =
    useInvestigation();

  const compatibleClusters = clusters.filter((c) => {
    if (state.selectedDomainId) {
      return c.domainId === state.selectedDomainId;
    }
    if (state.selectedMegatrendId) {
      const dom = domains.find((d) => d.id === c.domainId);
      return dom?.megatrendId === state.selectedMegatrendId;
    }
    return true;
  });

  return (
    <section className="rounded-[20px] border border-[#303034] bg-[#171719] p-8">
      <p className="text-xs font-medium text-[#A1A1A6]">
        {screenLabel} · Synthetic Demo Data · Selection Required
      </p>
      <h2 className="mt-2 text-[28px] font-semibold tracking-tight text-[#F5F5F7]">
        Select a technology cluster to inspect
      </h2>
      <p className="mt-2 max-w-2xl text-[15px] text-[#A1A1A6]">
        {activeDomain
          ? `Showing clusters compatible with domain ${activeDomain.name}.`
          : activeMegatrend
            ? `Showing clusters compatible with megatrend ${activeMegatrend.name}.`
            : 'No technology cluster is currently selected.'}{' '}
        Choose a cluster below or return to Discover (S01).
      </p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {compatibleClusters.map((cluster) => {
          const dom = domains.find((d) => d.id === cluster.domainId);
          return (
            <button
              key={cluster.id}
              type="button"
              onClick={() =>
                dispatch({
                  type: 'SELECT_CLUSTER',
                  clusterId: cluster.id,
                  discoveryMethod: 'direct',
                })
              }
              className="rounded-[16px] bg-[#222224] p-4 text-left transition-colors hover:bg-[#2A2A2E]"
            >
              <p className="text-xs text-[#A1A1A6]">
                {cluster.id} · {dom?.name}
              </p>
              <p className="mt-1 text-base font-semibold text-[#F5F5F7]">
                {cluster.name}
              </p>
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        <button
          type="button"
          onClick={() =>
            dispatch({ type: 'SET_SCREEN', screen: 'S01', targetSection: null })
          }
          className="rounded-full bg-[#2997FF] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          Return to S01 Screener
        </button>
      </div>
    </section>
  );
}
