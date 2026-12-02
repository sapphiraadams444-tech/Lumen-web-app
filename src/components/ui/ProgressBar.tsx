import { cn } from '../../lib/cn';

type ProgressTone = 'accent' | 'success' | 'inverse';

const fills: Record<ProgressTone, string> = { accent: 'bg-accent', success: 'bg-success', inverse: 'bg-white' };
const tracks: Record<ProgressTone, string> = { accent: 'bg-accent-track', success: 'bg-accent-track', inverse: 'bg-white/30' };

interface ProgressBarProps {
  value: number;
  label: string;
  valueText?: string;
  size?: 'sm' | 'md';
  /** inverse: white on an indigo hero tile. */
  tone?: ProgressTone;
  className?: string;
}

/** Continuous bar, for goals and time (e.g. "1.5 of 3 hours"). Course progress uses SegmentedProgress. */
export function ProgressBar({ value, label, valueText, size = 'md', tone = 'accent', className }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      aria-valuetext={valueText}
      className={cn('w-full overflow-hidden rounded-full', tracks[tone], size === 'sm' ? 'h-2' : 'h-3', className)}
    >
      <div className={cn('h-full rounded-full transition-[width] duration-slow ease-lumen', fills[tone])} style={{ width: `${clamped}%` }} />
    </div>
  );
}

interface SegmentedProgressProps {
  /** Number of segments, one per module. */
  total: number;
  done: number;
  label: string;
  /** Spoken value, e.g. "3 of 5 modules done". Required: progress is never a bare percentage. */
  valueText: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: Exclude<ProgressTone, 'success'>;
  /** A course's own category ink (Progress hero): filled segments in the ink, the rest in a pale wash of it. */
  ink?: string;
  className?: string;
}

const segHeights = { sm: 'h-1', md: 'h-2', lg: 'h-3' };

/** One segment per module: shows how many pieces are left, not a percentage. */
export function SegmentedProgress({ total, done, label, valueText, size = 'md', tone = 'accent', ink, className }: SegmentedProgressProps) {
  const count = Math.max(1, total);
  const filled = Math.max(0, Math.min(count, done));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={count}
      aria-valuenow={filled}
      aria-valuetext={valueText}
      className={cn('flex w-full', size === 'lg' ? 'gap-2' : 'gap-1', className)}
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn('flex-1 rounded-full transition-colors duration-slow ease-lumen', segHeights[size], !ink && (i < filled ? fills[tone] : tracks[tone]))}
          style={ink ? { background: i < filled ? ink : `color-mix(in srgb, ${ink} 18%, transparent)` } : undefined}
        />
      ))}
    </div>
  );
}
