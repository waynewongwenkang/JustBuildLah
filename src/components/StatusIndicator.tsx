import type { AnalyticalStatus } from '../types/foresight';

export const STATUS_META: Record<
  AnalyticalStatus,
  { color: string; defaultLabel: string; shortMeaning: string }
> = {
  Green: {
    color: '#74D99F',
    defaultLabel: 'Favourable',
    shortMeaning: 'Favourable indicator',
  },
  Amber: {
    color: '#E5B567',
    defaultLabel: 'Mixed or inconclusive',
    shortMeaning: 'Mixed or inconclusive indicator',
  },
  Red: {
    color: '#FF6961',
    defaultLabel: 'Unfavourable',
    shortMeaning: 'Unfavourable indicator',
  },
  Grey: {
    color: '#8E8E93',
    defaultLabel: 'Insufficient evidence',
    shortMeaning: 'Insufficient evidence',
  },
};

interface StatusIndicatorProps {
  status: AnalyticalStatus;
  label?: string;
  size?: 'sm' | 'md';
}

export function StatusIndicator({
  status,
  label,
  size = 'md',
}: StatusIndicatorProps) {
  const meta = STATUS_META[status];
  const displayLabel = label ?? meta.defaultLabel;

  return (
    <span
      className={`inline-flex items-center gap-2 font-medium whitespace-nowrap ${
        size === 'sm' ? 'text-xs' : 'text-sm'
      }`}
      style={{ color: meta.color }}
    >
      <span
        aria-hidden="true"
        className="inline-block shrink-0 rounded-full"
        style={{
          width: size === 'sm' ? '7px' : '8px',
          height: size === 'sm' ? '7px' : '8px',
          backgroundColor: meta.color,
        }}
      />
      <span>{displayLabel}</span>
    </span>
  );
}
