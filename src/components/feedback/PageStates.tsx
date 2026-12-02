import type { ReactNode } from 'react';
import { CloudOff, Download, RefreshCw, WifiOff } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../ui/EmptyState';
import { Button, ButtonLink } from '../ui/Button';
import { useOnline } from '../../state/network';
import type { LoadStatus } from '../../hooks/useSimulatedLoad';

/** Shown when a page needs the network and there isn't one: calm, and points to what still works. */
export function OfflinePageState({ title, headingLevel = 'h1' }: { title?: string; headingLevel?: 'h1' | 'h2' }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      framed
      icon={CloudOff}
      headingLevel={headingLevel}
      title={title ?? t('offline.page.title')}
      body={t('offline.page.body')}
      action={
        <ButtonLink to="/downloads" variant="primary" icon={Download}>
          {t('offline.action')}
        </ButtonLink>
      }
    />
  );
}

/** The request failed: say so plainly, one Retry, and a quiet way to what works without the network. */
export function NetworkErrorState({ onRetry, headingLevel = 'h1' }: { onRetry: () => void; headingLevel?: 'h1' | 'h2' }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      framed
      icon={WifiOff}
      tone="error"
      headingLevel={headingLevel}
      title={t('errors.network.title')}
      body={t('errors.network.body')}
      action={
        <Button variant="primary" icon={RefreshCw} onClick={onRetry}>
          {t('errors.retry')}
        </Button>
      }
      secondaryAction={
        <ButtonLink to="/downloads" variant="tertiary">
          {t('errors.network.downloads')}
        </ButtonLink>
      }
    />
  );
}

interface PageGateProps {
  status: LoadStatus;
  onRetry: () => void;
  skeleton: ReactNode;
  /** Pages that would fetch from a server show an offline state when offline. */
  needsNetwork?: boolean;
  offlineTitle?: string;
  /** h2 when the gate sits below the page's own h1. */
  headingLevel?: 'h1' | 'h2';
  children: ReactNode;
}

/** One place that decides: offline → error → loading (skeleton) → content. */
export function PageGate({ status, onRetry, skeleton, needsNetwork = true, offlineTitle, headingLevel = 'h1', children }: PageGateProps) {
  const online = useOnline();
  if (needsNetwork && !online) return <OfflinePageState title={offlineTitle} headingLevel={headingLevel} />;
  if (status === 'error') return <NetworkErrorState onRetry={onRetry} headingLevel={headingLevel} />;
  if (status === 'loading') return <>{skeleton}</>;
  return <>{children}</>;
}
