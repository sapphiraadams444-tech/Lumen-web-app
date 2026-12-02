import { Suspense, useEffect, useRef } from 'react';
import { Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { BottomNav, NavRail, Sidebar } from './Navigation';
import { TopBar } from './TopBar';
import { OfflineBanner } from './OfflineBanner';
import { PageSkeleton } from './PageSkeleton';
import { AssistantGate } from '../assistant/AssistantGate';
import { TitleSync } from './TitleSync';
import { DevGate } from '../dev/DevGate';
import { useAssistant } from '../../state/assistant';
import { cn } from '../../lib/cn';

/** Moves focus to <main> after client-side navigation so keyboard/screen-reader users land on the new page. */
function useFocusOnNavigate() {
  const { pathname } = useLocation();
  const first = useRef(true);
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);
  return mainRef;
}

export function AppShell() {
  const { t } = useTranslation();
  const mainRef = useFocusOnNavigate();
  // Desktop: the Ask Lumen panel docks beside the page, so the page makes room instead of being covered.
  const { open: assistantOpen } = useAssistant();

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-toast rounded-md bg-surface px-4 py-3 font-semibold text-accent-strong shadow-raised focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('common.skipToContent')}
      </a>

      <Sidebar />
      <NavRail />

      {/* Offsets = gutter + floating nav + gap (tokens: layout.railOffset / sidebarOffset). */}
      <div className={cn('md:pl-rail lg:pl-sidebar lg:pr-5', assistantOpen && 'lg:pr-panel')}>
        <TopBar />
        <OfflineBanner />
        {/* pb-40 keeps content clear of the bottom nav + floating AI button on mobile */}
        <main
          id="main"
          ref={mainRef}
          tabIndex={-1}
          className="mx-auto max-w-content px-4 pb-40 pt-4 focus:outline-none md:pb-20 md:pl-0 md:pr-6 md:pt-6 lg:pr-0"
        >
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <TitleSync />
      <DevGate />
      <AssistantGate />
      <BottomNav />
      <ScrollRestoration />
    </div>
  );
}
