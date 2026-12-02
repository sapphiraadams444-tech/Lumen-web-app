import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface ProgressRingProps {
  /** 0–100 */
  value: number;
  size?: number;
  stroke?: number;
  /** Accessible name, e.g. "Python Basics progress". */
  label: string;
  /** Spoken value, e.g. "6 of 9 modules done". Rings are always paired with words. */
  valueText?: string;
  tone?: 'accent' | 'success';
  /** Centre content (big number, check icon…). */
  children?: ReactNode;
  className?: string;
}

/** Thick SVG progress ring. Fill animates on change (micro-feedback); instant under reduced motion. */
export function ProgressRing({
  value,
  size = 96,
  stroke = 10,
  label,
  valueText,
  tone = 'accent',
  children,
  className,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;

  // Start empty and fill on mount so progress feels earned.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(clamped));
    return () => cancelAnimationFrame(id);
  }, [clamped]);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      aria-valuetext={valueText}
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-accent-track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap={shown > 0 ? 'round' : 'butt'}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - shown / 100)}
          className={cn(
            'transition-[stroke-dashoffset] duration-slow ease-lumen',
            tone === 'success' ? 'stroke-success' : 'stroke-accent',
          )}
        />
      </svg>
      {children && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>}
    </div>
  );
}
