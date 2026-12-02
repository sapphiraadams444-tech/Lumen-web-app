import { Suspense } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Logo } from './Logo';
import { LiteModePill } from './LiteModeToggle';
import { OfflineBanner } from './OfflineBanner';
import { LoadingRegion, Skeleton, SkeletonText } from '../ui/Skeleton';
import { TitleSync } from './TitleSync';
import { DevGate } from '../dev/DevGate';

/** Shell for landing, auth and onboarding: no app navigation, one focus. */
export function PublicLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const onAuthPage = pathname === '/login' || pathname === '/signup';
  const inOnboarding = pathname.startsWith('/onboarding');

  return (
    <div className="flex min-h-dvh flex-col bg-surface-canvas">
      <a
        href="#main"
        className="sr-only z-toast rounded-md bg-surface px-4 py-3 font-semibold text-accent-strong shadow-raised focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('common.skipToContent')}
      </a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex min-h-16 max-w-content flex-wrap items-center gap-2 px-4 py-2 md:px-6">
          <Logo to={inOnboarding ? null : '/'} />
          <div className="ml-auto flex items-center gap-2">
            <LiteModePill />
            {!onAuthPage && !inOnboarding && (
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center rounded-md px-3 font-semibold text-accent-strong hover:bg-accent-soft"
              >
                {t('auth.login.link')}
              </Link>
            )}
          </div>
        </div>
      </header>
      <OfflineBanner />
      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        <Suspense
          fallback={
            <LoadingRegion className="mx-auto flex max-w-md flex-col gap-4 px-4 py-10">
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
