import { Suspense } from 'react';
import { Outlet, ScrollRestoration } from 'react-router';
import { useTranslation } from 'react-i18next';
import { OfflineBanner } from './OfflineBanner';
import { LoadingRegion, Skeleton, SkeletonText } from '../ui/Skeleton';
import { AssistantGate } from '../assistant/AssistantGate';
import { TitleSync } from './TitleSync';
import { DevGate } from '../dev/DevGate';

/**
 * Distraction-free layout for lessons and enrolment (Essex Online / Open University):
 * no app navigation, just the task. Each page renders its own slim header with a way out.
 */
export function FocusLayout() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col bg-surface-canvas">
      <a
        href="#main"
        className="sr-only z-toast rounded-md bg-surface px-4 py-3 font-semibold text-accent-strong shadow-raised focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('common.skipToContent')}
      </a>
      <Suspense
        fallback={
          <LoadingRegion className="mx-auto flex w-full max-w-prose flex-col gap-4 px-4 py-10">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="aspect-video w-full rounded-lg" />
            <SkeletonText lines={4} />
          </LoadingRegion>
        }
      >
        <Outlet />
      </Suspense>
      <TitleSync />
      <DevGate />
      <AssistantGate />
      <ScrollRestoration />
    </div>
  );
}

/** Calm offline notice inside focus pages (they have no app shell). */
export function FocusOfflineBanner() {
  return <OfflineBanner />;
}
