import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { AlertCircle, type IconComponent } from './icons';
import { cn } from '../../lib/cn';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** Always required; use `hideLabel` to keep it for screen readers only (e.g. hero search). */
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  leadingIcon?: IconComponent;
  /** Element inside the right edge, e.g. a clear or show-password button. */
  trailing?: ReactNode;
  size?: 'md' | 'lg';
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hideLabel, hint, error, leadingIcon: Icon, trailing, size = 'md', id, className, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={inputId} className={cn('text-sm font-bold text-ink', hideLabel && 'sr-only')}>
        {label}
      </label>
      <div className="relative">
        {Icon && (
          <Icon
            aria-hidden
            className={cn(
              'pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink-muted',
              size === 'lg' ? 'left-4 h-6 w-6' : 'left-3 h-5 w-5',
            )}
          />
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'w-full bg-surface text-ink placeholder:text-ink-subtle',
            size === 'lg' ? 'rounded-full' : 'rounded-md',
            'transition-[border-color] duration-fast hover:border-ink-muted',
            'focus-visible:border-accent focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-0 focus-visible:outline-accent',
            'disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-muted',
            // 1.5px warm outline next to a visible label or search icon; errors get a 2px red border plus text.
            error ? 'border-2 border-danger' : 'border-1.5 border-line-outline',
            size === 'lg' ? 'min-h-14 py-3 text-base' : 'min-h-12 py-3 text-base',
            Icon ? (size === 'lg' ? 'pl-12' : 'pl-10') : 'pl-4',
            trailing ? 'pr-14' : 'pr-4',
          )}
          {...rest}
        />
        {trailing && <div className="absolute right-1 top-1/2 -translate-y-1/2">{trailing}</div>}
      </div>
      {error && (
        <p id={errorId} className="flex items-start gap-2 text-sm font-medium text-danger">
          <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
      {hint && (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  );
});
