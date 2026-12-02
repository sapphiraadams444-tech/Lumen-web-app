import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, X } from '../ui/icons';
import { LiteModePill } from './LiteModeToggle';
import { LanguageSwitcher } from './LanguageSwitcher';

interface FocusHeaderProps {
  /** Where the way-out goes, and its accessible name. */
  backTo: string;
  backLabel: string;
  /** "close" for lessons (leave the task), "back" for steps. */
  backIcon?: 'close' | 'back';
  title: string;
  subtitle?: string;
  /** Optional slot under the header row (e.g. course progress bar). */
  children?: ReactNode;
}

export function FocusHeader({ backTo, backLabel, backIcon = 'back', title, subtitle, children }: FocusHeaderProps) {
  const Icon = backIcon === 'close' ? X : ArrowLeft;
  return (
    // A white rounded bar floating on paper (references: Lesson, EnrolPay). The paper strip behind it
    // keeps scrolled content from showing through while it sticks.
    <div className="sticky top-0 z-nav bg-surface-canvas px-3 pt-3 md:px-5 md:pt-5">
      <header className="mx-auto max-w-content overflow-hidden rounded-lg bg-surface">
        <div className="flex min-h-16 items-center gap-3 px-3 py-2 md:px-4">
          <Link
            to={backTo}
            aria-label={backLabel}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-1.5 border-line-outline text-ink hover:border-ink"
          >
            <Icon aria-hidden className="h-5 w-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold leading-6 text-ink">{title}</p>
            {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
          </div>
          <LanguageSwitcher variant="pill" className="hidden md:block" />
          <LiteModePill className="shrink-0" />
        </div>
        {children}
      </header>
    </div>
  );
}
