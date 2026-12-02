import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle, type IconComponent } from './icons';
import { cn } from '../../lib/cn';

/**
 * neutral: paper pill. accent: "Up next". ink: "Free". celebrate: results and earned things only.
 * success / warning / danger: status, always with an icon.
 */
export type BadgeTone = 'neutral' | 'accent' | 'ink' | 'celebrate' | 'success' | 'warning' | 'danger';

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-sunken text-ink-secondary',
  accent: 'bg-accent-soft text-accent-strong',
  ink: 'bg-ink text-ink-inverse',
  celebrate: 'bg-celebrate text-celebrate-ink',
  success: 'bg-success-soft text-success-strong',
  warning: 'bg-warning-soft text-warning-strong',
  danger: 'bg-danger-soft text-danger-strong',
};

/** Status tones always carry an icon, so meaning never depends on colour alone. */
const defaultIcons: Partial<Record<BadgeTone, IconComponent>> = {
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: XCircle,
  accent: Info,
};

interface BadgeProps {
  tone?: BadgeTone;
  icon?: IconComponent | null;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone = 'neutral', icon, children, className }: BadgeProps) {
  const Icon = icon === null ? null : (icon ?? defaultIcons[tone]);
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full px-3 py-1 text-xs font-bold',
        tones[tone],
        className,
      )}
    >
      {Icon && <Icon aria-hidden className="h-3.5 w-3.5 shrink-0" />}
      <span>{children}</span>
    </span>
  );
}
