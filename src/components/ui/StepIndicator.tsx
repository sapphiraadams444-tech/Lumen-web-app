import { Check } from './icons';
import { useTranslation } from 'react-i18next';
import { SegmentedProgress } from './ProgressBar';
import { cn } from '../../lib/cn';

interface StepIndicatorProps {
  steps: string[];
  /** 0-based index of the current step. */
  current: number;
  /** compact: "Step 2 of 3 · Pay" + a segmented bar (phones). full: numbered circles joined by lines. */
  variant?: 'full' | 'compact';
  className?: string;
}

/**
 * Enrolment steps (references: EnrolConfirm, EnrolPay, MobileEnrolPay). Done = indigo circle with a
 * check; current = ink circle with its number and aria-current; upcoming = outlined number.
 * Works for 2-step (free) and 3-step (paid) flows.
 */
export function StepIndicator({ steps, current, variant = 'full', className }: StepIndicatorProps) {
  const { t } = useTranslation();
  const stepOf = t('common.stepOf', { current: current + 1, total: steps.length });

  if (variant === 'compact') {
    return (
      <div className={cn('flex min-w-0 flex-col gap-2', className)}>
        <p className="text-sm font-bold text-ink">{t('common.stepOfNamed', { step: stepOf, name: steps[current] })}</p>
        <SegmentedProgress total={steps.length} done={current + 1} size="sm" label={t('common.progressSteps')} valueText={stepOf} />
      </div>
    );
  }

  return (
    <nav aria-label={t('common.progressSteps')} className={className}>
      <ol className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {steps.map((label, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li key={label} aria-current={active ? 'step' : undefined} className="flex items-center gap-3">
              {i > 0 && <span aria-hidden className="h-0.5 w-8 rounded-full bg-line-outline" />}
              <span className="flex items-center gap-2 text-sm font-bold text-ink">
                <span
                  aria-hidden
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold',
                    done && 'bg-accent text-ink-inverse',
                    active && 'bg-ink text-ink-inverse',
                    !done && !active && 'border-1.5 border-line-outline text-ink-muted',
                  )}
                >
                  {done ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
                </span>
                <span className={cn(!done && !active && 'font-semibold text-ink-muted')}>
                  {label}
                  {done && <span className="sr-only"> {t('common.completed')}</span>}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
