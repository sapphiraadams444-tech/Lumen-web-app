import { useTranslation } from 'react-i18next';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/layout/PageHeader';
import { useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import { DataSavedCard } from './DashboardWidgets';
import { DownloadsList, useDownloadItems } from './DownloadsList';

/**
 * /downloads (references: Downloads, MobileDownloads): lessons grouped by course, each marked
 * "Works offline". The offline banner (from the shell) appears above when there's no connection.
 */
export default function DownloadsPage() {
  const { t } = useTranslation();
  const f = useFormat();
  const { state } = useLearner();
  const { items, totalMb } = useDownloadItems();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('downloads.title')}
        subtitle={items.length ? t('downloads.summary', { count: items.length, size: f.decimal(totalMb) }) : t('downloads.intro')}
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <DownloadsList showSummary={false} />
        <aside className="flex flex-col gap-4">
          <DataSavedCard state={state} />
          <Card as="section" padding="sm" className="flex flex-col gap-2">
            <h2 className="text-base font-bold">{t('downloads.tip.title')}</h2>
            <p className="text-sm text-ink-secondary">{t('downloads.tip.body')}</p>
            <p className="text-xs font-semibold text-ink-muted">{t('downloads.tip.note')}</p>
          </Card>
        </aside>
      </div>
    </div>
  );
}
