import { CheckCircle2, Download, Trash2 } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import { useDownloads } from '../../state/downloads';
import { useFormat } from '../../i18n/format';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';
import { cn } from '../../lib/cn';

interface DownloadButtonProps {
  courseId: string;
  lessonKey: string;
  className?: string;
}

/** Not downloaded → downloading (progress) → available offline (with size). */
export function DownloadButton({ courseId, lessonKey, className }: DownloadButtonProps) {
  const { t } = useTranslation();
  const f = useFormat();
  const downloads = useDownloads();
  const status = downloads.status(courseId, lessonKey);

  if (status.state === 'downloading') {
    const pct = Math.round(status.percent);
    return (
      <div className={cn('flex min-h-11 min-w-48 flex-col justify-center gap-1', className)}>
        <p aria-live="polite" className="text-sm font-semibold text-ink-secondary">
          {t('downloads.downloading', { percent: pct })}
        </p>
        <ProgressBar size="sm" value={status.percent} label={t('downloads.progressLabel')} valueText={t('downloads.downloading', { percent: pct })} />
      </div>
    );
  }

  if (status.state === 'saved') {
    return (
      <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', className)}>
        <p className="inline-flex items-center gap-1 text-sm font-semibold text-success-strong">
          <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />
          {status.audioOnly
            ? t('downloads.savedAudio', { size: f.decimal(status.sizeMb) })
            : t('downloads.savedLabel', { size: f.decimal(status.sizeMb) })}
        </p>
        <Button variant="tertiary" size="sm" icon={Trash2} onClick={() => downloads.remove(courseId, lessonKey)} className="-ml-2">
          {t('downloads.remove')}
        </Button>
      </div>
    );
  }

  const planned = downloads.plannedSize(courseId, lessonKey);
  return (
    <Button size="sm" icon={Download} onClick={() => downloads.start(courseId, lessonKey)} className={className}>
      {planned.audioOnly
        ? t('downloads.actionAudio', { size: f.decimal(planned.sizeMb) })
        : t('downloads.action', { size: f.decimal(planned.sizeMb) })}
    </Button>
  );
}
