import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { useOnline } from '../../state/network';
import { Banner } from '../ui/Banner';
import { ButtonLink } from '../ui/Button';

/** Calm, not alarming. Points to what still works instead of redirecting (keeps the learner's place). */
export function OfflineBanner() {
  const { t } = useTranslation();
  const online = useOnline();
  const { pathname } = useLocation();
  if (online) return null;
  const onDownloads = pathname.startsWith('/downloads');
  return (
    <div className="mx-auto max-w-content px-4 pt-4 md:px-6 lg:px-2">
      <Banner
        tone="offline"
        title={t('offline.title')}
        action={
          onDownloads ? undefined : (
            <ButtonLink to="/downloads" variant="inverse" size="sm">
              {t('offline.action')}
            </ButtonLink>
          )
        }
      >
        {onDownloads ? t('offline.bodyDownloads') : t('offline.body')}
      </Banner>
    </div>
  );
}
