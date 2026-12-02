import type { ReactNode } from 'react';
import type { IconComponent } from './icons';
import { cn } from '../../lib/cn';

interface EmptyStateProps {
  icon: IconComponent;
  title: string;
  body?: string;
  /** The ONE next step. Every empty state answers "what do I do now?". */
  action?: ReactNode;
  secondaryAction?: ReactNode;
  tone?: 'neutral' | 'error';
  headingLevel?: 'h1' | 'h2' | 'h3' | 'h4';
  /** Extra content below the actions (e.g. popular courses). */
  children?: ReactNode;
  /** Sit on its own white tile (page-level states on paper). Leave off inside cards. */
  framed?: boolean;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  secondaryAction,
  tone = 'neutral',
  headingLevel: Heading = 'h2',
  children,
  framed,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-4 py-12 text-center', framed && 'rounded-xl bg-surface px-6 md:py-16', className)}>
      <div
        className={cn(
          'mb-5 flex h-16 w-16 items-center justify-center rounded-full',
          tone === 'error' ? 'bg-danger-soft text-danger-strong' : 'bg-accent-soft text-accent-strong',
        )}
      >
        <Icon aria-hidden className="h-8 w-8" />
      </div>
      <Heading className="max-w-prose text-xl">{title}</Heading>
      {body && <p className="mt-2 max-w-prose text-base text-ink-muted">{body}</p>}
      {(action || secondaryAction) && (
        <div className="mt-6 flex w-full max-w-sm flex-col items-stretch gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:items-center sm:justify-center">
          {action}
          {secondaryAction}
        </div>
      )}
      {children && <div className="mt-8 w-full">{children}</div>}
    </div>
  );
}
