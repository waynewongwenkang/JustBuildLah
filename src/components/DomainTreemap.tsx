import { useState } from 'react';
import type {
  AnalyticalStatus,
  MomentumAnalysis,
  TechnologyCluster,
} from '../types/foresight';

interface DomainTreemapProps {
  clusters: TechnologyCluster[];
  momentumByClusterId: Record<string, MomentumAnalysis>;
  selectedClusterId: string;
  startYear: number;
  endYear: number;
  overlapDisclosure?: string | null;
  onSelectCluster: (clusterId: string) => void;
}

const TREEMAP_PALETTE: Record<
  AnalyticalStatus,
  {
    bg: string;
    bgHover: string;
    borderIdle: string;
    borderSelected: string;
    metricText: string;
  }
> = {
  Green: {
    bg: '#163B2F',
    bgHover: '#1B4839',
    borderIdle: '#265E4B',
    borderSelected: '#74D99F',
    metricText: '#74D99F',
  },
  Amber: {
    bg: '#3E2F18',
    bgHover: '#4C391D',
    borderIdle: '#6B5128',
    borderSelected: '#E5B567',
    metricText: '#E5B567',
  },
  Red: {
    bg: '#442327',
    bgHover: '#522A2F',
    borderIdle: '#6E383F',
    borderSelected: '#FF6961',
    metricText: '#F2948E',
  },
  Grey: {
    bg: '#242428',
    bgHover: '#2D2D32',
    borderIdle: '#3A3A40',
    borderSelected: '#A1A1A6',
    metricText: '#A1A1A6',
  },
};

export function DomainTreemap({
  clusters,
  momentumByClusterId,
  selectedClusterId,
  startYear,
  endYear,
  overlapDisclosure,
  onSelectCluster,
}: DomainTreemapProps) {
  const [hoveredClusterId, setHoveredClusterId] = useState<string | null>(null);

  if (clusters.length === 0) {
    return (
      <div className="rounded-[14px] bg-[#222224] p-6 text-sm text-[#A1A1A6]">
        No technology clusters are available in this domain.
      </div>
    );
  }

  const items = clusters.map((cluster) => {
    const momentum = momentumByClusterId[cluster.id] ?? null;
    const hasData = Boolean(
      momentum && momentum.enrichedSeries.some((p) => p.includedInAnalyticalPeriod)
    );
    const totalFamilies = hasData && momentum ? momentum.effectiveTotalFamilies : 0;
    const cagrPct = hasData && momentum ? momentum.effectiveCagrPct : null;
    const status: AnalyticalStatus = hasData && momentum ? momentum.status : 'Grey';
    return { cluster, momentum, hasData, totalFamilies, cagrPct, status };
  });

  const domainTotalFamilies = items.reduce(
    (sum, item) => sum + Math.max(0, item.totalFamilies),
    0
  );
  const anyPatentData = items.some((i) => i.hasData);

  const hoveredItem = hoveredClusterId
    ? items.find((i) => i.cluster.id === hoveredClusterId) ?? null
    : null;

  return (
    <div className="relative">
      <div
        role="group"
        aria-label={`Domain clusters treemap for ${startYear} to ${endYear}`}
        className="flex min-h-[104px] w-full flex-col gap-2.5 sm:flex-row"
      >
        {items.map(({ cluster, hasData, totalFamilies, cagrPct, status }) => {
          const isSelected = cluster.id === selectedClusterId;
          const isHovered = cluster.id === hoveredClusterId;
          const palette = TREEMAP_PALETTE[status];
          const weight = domainTotalFamilies > 0 ? Math.max(totalFamilies, 1) : 1;
          const sharePct =
            domainTotalFamilies > 0 && !overlapDisclosure
              ? ((totalFamilies / domainTotalFamilies) * 100).toFixed(0)
              : null;

          const cagrDisplay =
            cagrPct !== null ? `${cagrPct.toFixed(1)}%` : 'Unavailable';
          const countDisplay = hasData
            ? `${totalFamilies.toLocaleString()} families`
            : 'Counts unavailable';

          return (
            <button
              key={cluster.id}
              type="button"
              aria-pressed={isSelected}
              aria-label={`${cluster.name}: ${countDisplay} in ${startYear}–${endYear}, CAGR ${cagrDisplay}`}
              onClick={() => onSelectCluster(cluster.id)}
              onMouseEnter={() => setHoveredClusterId(cluster.id)}
              onMouseLeave={() =>
                setHoveredClusterId((prev) =>
                  prev === cluster.id ? null : prev
                )
              }
              onFocus={() => setHoveredClusterId(cluster.id)}
              onBlur={() =>
                setHoveredClusterId((prev) =>
                  prev === cluster.id ? null : prev
                )
              }
              style={{
                flexGrow: weight,
                flexBasis: '160px',
                backgroundColor: isHovered ? palette.bgHover : palette.bg,
                borderColor: isSelected
                  ? palette.borderSelected
                  : palette.borderIdle,
              }}
              className="group flex min-w-0 flex-col justify-between rounded-[14px] border px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2997FF]"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="truncate text-[16px] font-semibold tracking-tight text-[#F5F5F7]">
                  {cluster.name}
                </span>
                {isSelected && (
                  <span className="shrink-0 text-[11px] font-medium text-[#F5F5F7]/85">
                    Selected
                  </span>
                )}
              </div>

              <div
                className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-medium tabular-nums"
                style={{ color: palette.metricText }}
              >
                <span>{countDisplay}</span>
                <span aria-hidden="true" className="opacity-60">
                  ·
                </span>
                <span>{cagrDisplay}</span>
                {sharePct && (
                  <span className="ml-auto text-[11px] font-normal text-[#F5F5F7]/65">
                    {sharePct}% share
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Treemap Tooltip (Volume + CAGR) */}
      <div
        role="status"
        aria-live="polite"
        className="mt-2.5 flex min-h-[22px] flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1A6]"
      >
        {hoveredItem ? (
          <p className="text-[#F5F5F7] tabular-nums">
            <span className="font-semibold">{hoveredItem.cluster.name}</span>{' '}
            ({hoveredItem.cluster.id}):{' '}
            <span>
              {hoveredItem.hasData
                ? `${hoveredItem.totalFamilies.toLocaleString()} patent families`
                : 'Patent counts unavailable'}
            </span>
            {domainTotalFamilies > 0 && !overlapDisclosure && (
              <span>
                {' '}
                (
                {(
                  (hoveredItem.totalFamilies / domainTotalFamilies) *
                  100
                ).toFixed(1)}
                % of domain)
              </span>
            )}{' '}
            ·{' '}
            <span>
              {startYear}–{endYear} CAGR:{' '}
              {hoveredItem.cagrPct !== null
                ? `${hoveredItem.cagrPct.toFixed(1)}%`
                : 'Unavailable'}
            </span>
          </p>
        ) : (
          <p>
            Click any cluster block to inspect its patent trajectory and commercial
            evidence. Hover or focus for exact volume and CAGR.
          </p>
        )}
        <span className="text-[#8E8E93] tabular-nums">
          {anyPatentData
            ? overlapDisclosure
              ? `Cluster sum (non-exclusive): ${domainTotalFamilies.toLocaleString()}`
              : `Domain total: ${domainTotalFamilies.toLocaleString()} families`
            : 'Patent volume: Unavailable'}
        </span>
      </div>

      {overlapDisclosure && (
        <p className="mt-2 text-[11px] leading-relaxed text-[#E5B567]/90">
          Overlap disclosure: {overlapDisclosure}
        </p>
      )}
    </div>
  );
}
