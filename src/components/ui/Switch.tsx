import { useId } from 'react';
import type { IconComponent } from './icons';
import { cn } from '../../lib/cn';

interface SwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  icon?: IconComponent;
  /** Smaller track, for lists of settings (reference: settings layout). */
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}

/** Full-row switch: the label is part of the hit area (≥ 44px tall). */
export function Switch({ label, description, checked, onChange, icon: Icon, compact, disabled, className }: SwitchProps) {
  const descId = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={description ? descId : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex w-full items-center rounded-md py-2 text-left transition-colors duration-fast hover:bg-surface-sunken disabled:cursor-not-allowed disabled:opacity-60',
        compact ? 'min-h-11 gap-3' : 'min-h-12 gap-4',
        className,
      )}
    >
      {Icon && <Icon aria-hidden className={cn('h-5 w-5 shrink-0', checked ? 'text-accent-strong' : 'text-ink-secondary')} filled={checked} />}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">{label}</span>
        {description && (
          <span id={descId} className="mt-0.5 block text-sm text-ink-muted">
            {description}
          </span>
        )}
      </span>
      <span
        aria-hidden
        className={cn(
          // Off track is line-strong (3.9:1) so the control is visible without its label.
          'relative inline-flex shrink-0 items-center rounded-full p-1 transition-colors duration-fast',
          compact ? 'h-6 w-11' : 'h-8 w-14',
          checked ? 'bg-accent' : 'bg-line-strong',
        )}
      >
        <span
          className={cn(
            'rounded-full bg-surface transition-transform duration-fast ease-lumen',
            compact ? 'h-4 w-4' : 'h-6 w-6',
            checked ? (compact ? 'translate-x-5' : 'translate-x-6') : 'translate-x-0',
          )}
        />
      </span>
    </button>
  );
}
