import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/cn';

/** Shared logo geometry (32×32): an open book with a leaf sprouting from the spine. */
export const LOGO_PATHS = {
  leftPage: 'M7 11.2c0-.9.7-1.6 1.6-1.6 3 0 5.5 1 6.6 2.9v12.3c-1.3-1.5-3.8-2.3-6.6-2.3-.9 0-1.6-.7-1.6-1.6Z',
  rightPage: 'M16.8 15.6c1.2-1.4 3.6-2.1 6.6-2.1.9 0 1.6.7 1.6 1.6v6.3c0 .9-.7 1.6-1.6 1.6-2.8 0-5.3.8-6.6 2.3Z',
  leaf: 'M16.9 14.1c-.1-4.6 2.5-8 7.4-9.1.4 4.9-2.3 8.2-7.4 9.1Z',
};

/** onAccent: a white tile with indigo pages, so the mark stays visible on indigo panels. */
export function LogoMark({ className, onAccent }: { className?: string; onAccent?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('h-8 w-8 shrink-0', className)}>
      <rect width="32" height="32" rx="9" className={onAccent ? 'fill-white' : 'fill-accent'} />
      <path d={LOGO_PATHS.leftPage} className={onAccent ? 'fill-accent' : 'fill-white'} />
      <path d={LOGO_PATHS.rightPage} className={onAccent ? 'fill-accent' : 'fill-white'} />
      <path d={LOGO_PATHS.leaf} className="fill-accent-muted" />
    </svg>
  );
}

/**
 * Logo linking home. `compact` = mark only (tablet rail).
 * Pass `to={null}` for a non-link logo (onboarding keeps the learner focused).
 */
export function Logo({
  compact,
  inverse,
  onAccent,
  className,
  to = '/home',
}: {
  compact?: boolean;
  /** White wordmark for the dark sidebar. */
  inverse?: boolean;
  /** On an indigo panel (auth): white tile so the mark doesn't disappear. */
  onAccent?: boolean;
  className?: string;
  to?: string | null;
}) {
  const { t } = useTranslation();
  const content = (
    <>
      <LogoMark onAccent={onAccent} />
      {!compact && (
        <span aria-hidden={!!to} className={cn('font-display text-xl font-extrabold tracking-tight', inverse ? 'text-ink-inverse' : 'text-ink')}>
          {t('app.name')}
        </span>
      )}
    </>
  );
  if (to === null) return <span className={cn('inline-flex min-h-11 items-center gap-2', className)}>{content}</span>;
  return (
    <Link to={to} aria-label={t('nav.homeLink')} className={cn('inline-flex min-h-11 items-center gap-2 rounded-md', className)}>
      {content}
    </Link>
  );
}
