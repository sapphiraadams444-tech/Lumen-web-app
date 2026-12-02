import { Suspense } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Logo } from './Logo';
import { LiteModeIconButton, LiteModePill } from './LiteModeToggle';
import { LanguageSwitcher } from './LanguageSwitcher';
import { OfflineBanner } from './OfflineBanner';
import { ButtonLink } from '../ui/Button';
import { LoadingRegion, Skeleton, SkeletonText } from '../ui/Skeleton';
import { TitleSync } from './TitleSync';
import { DevGate } from '../dev/DevGate';

/** Landing header (reference: Landing): logo, browse, language, Lite mode, Log in and one "Get started". */
function LandingHeader() {
  const { t } = useTranslation();
  return (
    <header className="px-4 pt-4 md:px-6">
      <div className="mx-auto flex min-h-16 max-w-content flex-wrap items-center gap-x-3 gap-y-2">
        <Logo to="/" />
        <nav aria-label={t('nav.label')} className="ml-auto flex items-center gap-2">
          <Link to="/explore" className="hidden min-h-11 items-center rounded-md px-3 font-semibold text-ink hover:text-accent lg:inline-flex">
            {t('landing.browse')}
          </Link>
          <LanguageSwitcher variant="pill" className="hidden md:block" />
          <LanguageSwitcher variant="icon" className="md:hidden" />
          <LiteModePill className="hidden md:inline-flex" />
          <span className="md:hidden">
            <LiteModeIconButton />
          </span>
          <Link to="/login" className="inline-flex min-h-11 items-center rounded-md px-3 font-bold text-ink hover:text-accent">
            {t('auth.login.link')}
          </Link>
          <ButtonLink to="/signup" variant="dark" size="sm" className="hidden sm:inline-flex">
            {t('landing.getStarted')}
          </ButtonLink>
        </nav>
      </div>
    </header>
  );
}

/** Shell for landing, auth and onboarding: no app navigation, one focus. Auth and onboarding draw their own headers. */
export function PublicLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const onLanding = pathname === '/';

  return (
    <div className="flex min-h-dvh flex-col bg-surface-canvas">
      <a
        href="#main"
        className="sr-only z-toast rounded-md bg-surface px-4 py-3 font-semibold text-accent-strong shadow-raised focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('common.skipToContent')}
      </a>
      {onLanding && <LandingHeader />}
      <OfflineBanner />
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col focus:outline-none">
        <Suspense
          fallback={
            <LoadingRegion className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-10">
              <Skeleton className="h-8 w-2/3" />
              <SkeletonText lines={3} />
            </LoadingRegion>
          }
        >
          <Outlet />
        </Suspense>
      </main>
      <TitleSync />
      <DevGate />
      <ScrollRestoration />
    </div>
  );
}
