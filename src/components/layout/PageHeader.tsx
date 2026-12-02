import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Search } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import { LiteModePill } from './LiteModeToggle';
import { LanguageSwitcher } from './LanguageSwitcher';
import { cn } from '../../lib/cn';

/** Compact course search for page headers: one step from any screen to results. */
export function HeaderSearch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    navigate(q.trim() ? `/explore?q=${encodeURIComponent(q.trim())}` : '/explore');
    setQ('');
  };
  return (
    <form role="search" onSubmit={onSubmit} className={cn('relative w-full max-w-sm', className)}>
      <label htmlFor="header-search" className="sr-only">
        {t('home.search.label')}
      </label>
      <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" />
      <input
        id="header-search"
        type="search"
        enterKeyHint="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('header.searchPlaceholder')}
        className="min-h-12 w-full rounded-full border-1.5 border-line-outline bg-surface pl-12 pr-4 text-base placeholder:text-ink-subtle hover:border-ink-muted focus-visible:border-accent"
      />
    </form>
  );
}

interface PageHeaderProps {
  /** The page's h1. Omit when the h1 lives elsewhere (Home's hero) and pass `lead` instead. */
  title?: string;
  titleId?: string;
  eyebrow?: ReactNode;
  subtitle?: ReactNode;
  /** Left-side content instead of a title (e.g. Home's greeting). */
  lead?: ReactNode;
  /** Show the compact search on desktop. */
  search?: boolean;
  className?: string;
}

/**
 * The header row from the references: title on the left; search (desktop), the language pill and
 * the Lite mode pill (tablet and desktop) on the right. On phones these live in the top bar / settings.
 */
export function PageHeader({ title, titleId, eyebrow, subtitle, lead, search, className }: PageHeaderProps) {
  return (
    <header className={cn('flex flex-wrap items-center gap-x-4 gap-y-3', className)}>
      <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
        {lead}
        {eyebrow}
        {title && (
          <h1 id={titleId} className="text-2xl md:text-3xl">
            {title}
          </h1>
        )}
        {subtitle && <p className="text-ink-muted">{subtitle}</p>}
      </div>
      {search && <HeaderSearch className="hidden lg:block" />}
      <div className="hidden items-center gap-2 md:flex">
        <LanguageSwitcher variant="pill" />
        <LiteModePill />
      </div>
    </header>
  );
}
