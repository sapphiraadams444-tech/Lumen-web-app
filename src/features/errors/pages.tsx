import { useRouteError } from 'react-router';
import { useState } from 'react';
import { Compass, Hammer, RefreshCw, WifiOff } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button, ButtonLink } from '../../components/ui/Button';
import { useOnline } from '../../state/network';
import { NetworkError } from '../../lib/api';
import { isPageLoadFailure, refreshAppShell } from '../../lib/pageLoad';

type PlaceholderScreen = 'home' | 'explore' | 'learning' | 'achievements' | 'profile' | 'help' | 'enrol' | 'learn';

/** Temporary screen for routes built in later phases. */
export function ComingSoon({ screen, phase }: { screen: PlaceholderScreen; phase: number }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={Hammer}
      headingLevel="h1"
      title={t(`placeholder.screens.${screen}`)}
      body={t('placeholder.body', { phase })}
      action={
        <ButtonLink to="/styleguide" variant="primary">
          {t('placeholder.action')}
        </ButtonLink>
      }
    />
  );
}

export function NotFound() {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={Compass}
      headingLevel="h1"
      title={t('errors.notFound.title')}
      body={t('errors.notFound.body')}
      action={
        <ButtonLink to="/home" variant="primary">
          {t('errors.notFound.action')}
        </ButtonLink>
      }
    />
  );
}

/**
 * Router error boundary: also catches a lazy page that failed to download
 * (common on flaky 3G), so it explains the network case separately.
 */
export function RouteError() {
  const { t } = useTranslation();
  const error = useRouteError();
  const online = useOnline();
  const [refreshing, setRefreshing] = useState(false);
  const chunkFailed = isPageLoadFailure(error);
  const network = !online || error instanceof NetworkError;

  return (
    <div className="mx-auto max-w-content px-4 py-10">
      <EmptyState
        icon={network ? WifiOff : RefreshCw}
        tone="error"
        headingLevel="h1"
        title={network ? t('errors.network.title') : chunkFailed ? t('errors.pageFiles.title') : t('errors.generic.title')}
        body={network ? t('errors.network.body') : chunkFailed ? t('errors.pageFiles.body') : t('errors.generic.body')}
        action={
          <Button variant="primary" icon={RefreshCw} loading={refreshing} onClick={() => {
            setRefreshing(true);
            void refreshAppShell().finally(() => window.location.reload());
          }}>
            {t('errors.retry')}
          </Button>
        }
        secondaryAction={<ButtonLink to="/home">{t('errors.notFound.action')}</ButtonLink>}
      />
    </div>
  );
}
