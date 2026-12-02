import { CheckCircle2, CloudOff, Download, Headphones, Trash2 } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../components/ui/EmptyState';
import { ButtonLink } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { lessonTypeIcon } from '../../components/course/ContinueCard';
import { CourseThumbnail } from '../../components/course/CourseThumbnail';
import { getCourse } from '../../data/courses';
import { useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import { useDownloads } from '../../state/downloads';
import { useOnline } from '../../state/network';
import { allLessons } from '../../lib/progress';
import { lessonPath } from '../../lib/recommend';

/** Every saved lesson with its course, plus the total size (for headers and summaries). */
export function useDownloadItems() {
  const { state } = useLearner();
  const items = Object.values(state.downloads)
    .map((d) => {
      const course = getCourse(d.courseId);
      const ref = course && allLessons(course).find((l) => l.key === d.lessonKey);
      return course && ref ? { d, course, ref } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const totalMb = items.reduce((n, i) => n + i.d.sizeMb, 0);
  return { items, totalMb };
}

/**
 * Downloaded lessons grouped by course (references: Downloads, MobileDownloads): each with its
 * week, format and size, "Works offline", Open and Remove. Used by /downloads and My learning.
 */
export function DownloadsList({ headingLevel: Heading = 'h2', showSummary = true }: { headingLevel?: 'h2' | 'h3'; showSummary?: boolean }) {
  const { t } = useTranslation();
  const f = useFormat();
  const online = useOnline();
  const downloads = useDownloads();
  const { items, totalMb } = useDownloadItems();

  if (items.length === 0) {
    return online ? (
      <EmptyState
        framed
        icon={Download}
        headingLevel={Heading}
        title={t('downloads.empty.title')}
        body={t('downloads.empty.body')}
        action={
          <ButtonLink to="/learning" variant="primary">
            {t('downloads.empty.action')}
          </ButtonLink>
        }
      />
    ) : (
      <EmptyState
        framed
        icon={CloudOff}
        headingLevel={Heading}
        title={t('offline.nothingDownloaded.title')}
        body={t('offline.nothingDownloaded.body')}
        action={
          <ButtonLink to="/home" variant="primary">
            {t('offline.nothingDownloaded.action')}
          </ButtonLink>
        }
      />
    );
  }

  const byCourse = new Map<string, typeof items>();
  items.forEach((i) => byCourse.set(i.course.id, [...(byCourse.get(i.course.id) ?? []), i]));

  return (
    <div className="flex flex-col gap-6">
      {showSummary && <p className="text-sm font-semibold text-ink-muted">{t('downloads.summary', { count: items.length, size: f.decimal(totalMb) })}</p>}
      {[...byCourse.values()].map((group) => (
        <section key={group[0].course.id} aria-label={group[0].course.title} className="flex flex-col gap-3">
          <Heading className="text-lg">{group[0].course.title}</Heading>
          <ul className="flex flex-col gap-2">
            {group.map(({ d, course, ref }) => {
              const KindIcon = d.audioOnly ? Headphones : lessonTypeIcon[ref.lesson.type];
              const kind = d.audioOnly ? t('downloads.kindAudio') : t(`course.lessonType.${ref.lesson.type}`);
              return (
                <li key={ref.key} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface p-3 pr-4">
                  <CourseThumbnail category={course.category} iconSize="sm" className="h-12 w-12 shrink-0 rounded-lg" />
                  <div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
                    <p className="font-bold">{ref.lesson.title}</p>
                    <p className="inline-flex flex-wrap items-center gap-1 text-sm text-ink-muted">
                      <KindIcon aria-hidden className="h-4 w-4 shrink-0" />
                      {t('downloads.rowMeta', { week: ref.module.week, kind, size: f.decimal(d.sizeMb) })}
                    </p>
                    <p className="inline-flex items-center gap-1 text-sm font-semibold text-success-strong">
                      <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />
                      {t('downloads.worksOfflineShort')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <ButtonLink to={lessonPath(course.id, ref)} size="sm" aria-label={t('downloads.openNamed', { lesson: ref.lesson.title })}>
                      {t('downloads.open')}
                    </ButtonLink>
                    <IconButton
                      icon={Trash2}
                      size="md"
                      label={t('downloads.removeNamed', { lesson: ref.lesson.title })}
                      onClick={() => downloads.remove(course.id, ref.key)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
