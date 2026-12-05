import { useState } from 'react';
import type { AnalyticalStatus, EnrichedPatentYearPoint } from '../types/foresight';

interface PatentTrajectoryChartProps {
  series: EnrichedPatentYearPoint[];
  clusterName: string;
  status: AnalyticalStatus;
  startYear: number;
  endYear: number;
}

const CHART_ACCENT: Record<AnalyticalStatus, { bar: string; barActive: string }> = {
  Green: { bar: '#53AA8D', barActive: '#74D99F' },
  Amber: { bar: '#C89B53', barActive: '#E5B567' },
  Red: { bar: '#C9635E', barActive: '#FF6961' },
  Grey: { bar: '#6E6E75', barActive: '#A1A1A6' },
};

function computeNiceMax(rawMax: number): number {
  if (rawMax <= 0) return 10;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let niceNorm = 1;
  if (normalized <= 1) niceNorm = 1;
  else if (normalized <= 1.2) niceNorm = 1.2;
  else if (normalized <= 1.5) niceNorm = 1.5;
  else if (normalized <= 2) niceNorm = 2;
  else if (normalized <= 2.5) niceNorm = 2.5;
  else if (normalized <= 3) niceNorm = 3;
  else if (normalized <= 4) niceNorm = 4;
  else if (normalized <= 5) niceNorm = 5;
  else if (normalized <= 6) niceNorm = 6;
  else if (normalized <= 8) niceNorm = 8;
  else niceNorm = 10;
  return niceNorm * magnitude;
}

export function PatentTrajectoryChart({
  series,
  clusterName,
  status,
  startYear,
  endYear,
}: PatentTrajectoryChartProps) {
  const [viewMode, setViewMode] = useState<'annual' | 'cumulative'>('annual');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (series.length === 0) {
    return (
      <div className="rounded-[14px] bg-[#222224] p-6 text-sm text-[#A1A1A6]">
        No patent observations are available for {startYear}–{endYear}.
      </div>
    );
  }

  const hasIncompleteYears = series.some((p) => p.completeness !== 'complete');

  const width = 620;
  const height = 220;
  const padLeft = 46;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const values = series.map((p) =>
    viewMode === 'annual' ? p.familyCount : p.cumulativeCount
  );
  const rawMax = Math.max(...values, 1);
  const yMax = computeNiceMax(rawMax);
  const yTicks = [0, Math.round(yMax / 2), yMax];

  const stepX = plotW / Math.max(1, series.length);
  const barW = Math.min(26, Math.max(10, stepX * 0.56));
  const accent = CHART_ACCENT[status];

  const activeIndex =
    hoveredIndex !== null && hoveredIndex < series.length ? hoveredIndex : null;
  const activePoint = activeIndex !== null ? series[activeIndex] : null;

  const linePoints = series
    .map((pt, i) => {
      const cx = padLeft + stepX * i + stepX / 2;
      const val = pt.cumulativeCount;
      const cy = padTop + plotH - (val / yMax) * plotH;
      return `${cx},${cy}`;
    })
    .join(' ');

  const areaPoints =
    series.length > 0
      ? `${padLeft + stepX / 2},${padTop + plotH} ${linePoints} ${
          padLeft + stepX * (series.length - 1) + stepX / 2
        },${padTop + plotH}`
      : '';

  const showYearTick = (year: number, idx: number): boolean => {
    if (series.length <= 6) return true;
    if (idx === 0 || idx === series.length - 1) return true;
    return year % 5 === 0;
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Patent chart mode"
          className="inline-flex items-center gap-1"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'annual'}
            onClick={() => setViewMode('annual')}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'annual'
                ? 'bg-[#0F2A44] text-[#2997FF]'
                : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
            }`}
          >
            Annual
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'cumulative'}
            onClick={() => setViewMode('cumulative')}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'cumulative'
                ? 'bg-[#0F2A44] text-[#2997FF]'
                : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
            }`}
          >
            Cumulative
          </button>
        </div>

        <p className="text-xs text-[#A1A1A6] tabular-nums">
          {activePoint ? (
            <span className="text-[#F5F5F7]">
              {activePoint.year}:{' '}
              {viewMode === 'annual'
                ? `${activePoint.familyCount.toLocaleString()} families`
                : `${activePoint.cumulativeCount.toLocaleString()} cumulative`}
              {activePoint.yoyGrowthPct !== null
                ? ` (${activePoint.yoyGrowthPct > 0 ? '+' : ''}${activePoint.yoyGrowthPct}% YoY)`
                : ''}
              {activePoint.completeness !== 'complete'
                ? ` · ${activePoint.completeness.replace('_', ' ')}`
                : ''}
            </span>
          ) : viewMode === 'annual' ? (
            `Annual patent families (${startYear}–${endYear})`
          ) : (
            `Cumulative sum from ${startYear}`
          )}
        </p>
      </div>

      <div className="mt-4 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${clusterName} ${viewMode} patent family counts from ${startYear} to ${endYear}`}
          className="w-full min-w-[420px] select-none"
        >
          {yTicks.map((tick) => {
            const y = padTop + plotH - (tick / yMax) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#2B2B30"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#8E8E93"
                  fontSize="11"
                  className="tabular-nums"
                >
                  {tick.toLocaleString()}
                </text>
              </g>
            );
          })}

          {viewMode === 'cumulative' && series.length > 1 && (
            <>
              <polygon
                points={areaPoints}
                fill={accent.bar}
                fillOpacity="0.14"
              />
              <polyline
                fill="none"
                stroke={accent.barActive}
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={linePoints}
              />
            </>
          )}

          {series.map((pt, i) => {
            const val =
              viewMode === 'annual' ? pt.familyCount : pt.cumulativeCount;
            const barH = Math.max(2, (val / yMax) * plotH);
            const cx = padLeft + stepX * i + stepX / 2;
            const x = cx - barW / 2;
            const y = padTop + plotH - barH;
            const isHovered = i === activeIndex;
            const isPotentiallyIncomplete = pt.completeness === 'potentially_incomplete';
            const isMateriallyIncomplete = pt.completeness === 'materially_incomplete';

            return (
              <g
                key={pt.year}
                onMouseEnter={() => setHoveredIndex(i)}
                onMouseLeave={() => setHoveredIndex(null)}
                onFocus={() => setHoveredIndex(i)}
                onBlur={() => setHoveredIndex(null)}
                tabIndex={0}
                aria-label={`${pt.year}: ${pt.familyCount.toLocaleString()} annual families, ${pt.cumulativeCount.toLocaleString()} cumulative (${pt.completeness.replace('_', ' ')})`}
                className="cursor-pointer outline-none"
              >
                {viewMode === 'annual' ? (
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={4}
                    fill={
                      isMateriallyIncomplete
                        ? 'transparent'
                        : isHovered
                          ? accent.barActive
                          : accent.bar
                    }
                    fillOpacity={
                      isMateriallyIncomplete
                        ? 0.15
                        : isPotentiallyIncomplete
                          ? 0.52
                          : isHovered
                            ? 1
                            : 0.92
                    }
                    stroke={
                      isMateriallyIncomplete || isPotentiallyIncomplete
                        ? '#E5B567'
                        : 'none'
                    }
                    strokeWidth={isMateriallyIncomplete ? 1.5 : 1}
                    strokeDasharray={
                      isMateriallyIncomplete || isPotentiallyIncomplete ? '3 2' : undefined
                    }
                  />
                ) : (
                  <circle
                    cx={cx}
                    cy={y}
                    r={isHovered ? 5.5 : 3.5}
                    fill={isMateriallyIncomplete ? '#171719' : accent.barActive}
                    stroke={
                      isMateriallyIncomplete || isPotentiallyIncomplete
                        ? '#E5B567'
                        : '#171719'
                    }
                    strokeWidth="1.5"
                  />
                )}

                {isHovered && (
                  <text
                    x={cx}
                    y={Math.max(12, y - 6)}
                    textAnchor="middle"
                    fill="#F5F5F7"
                    fontSize="11"
                    fontWeight="600"
                    className="tabular-nums"
                  >
                    {val.toLocaleString()}
                  </text>
                )}

                {showYearTick(pt.year, i) && (
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    fill={isHovered ? '#F5F5F7' : '#8E8E93'}
                    fontSize="11"
                    className="tabular-nums"
                  >
                    {pt.year}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {hasIncompleteYears && (
        <p className="mt-2 text-[11px] text-[#E5B567]/90">
          Dashed amber bars/markers indicate potentially or materially incomplete recent priority
          years affected by patent publication lag (never interpreted as technology decline).
        </p>
      )}
    </div>
  );
}
