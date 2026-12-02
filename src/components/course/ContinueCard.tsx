import { useId } from 'react';
import { BookOpenText, CalendarClock, FileQuestion, Laptop, PlayCircle, Smartphone } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import type { InProgress } from '../../lib/recommend';
import { lessonPath } from '../../lib/recommend';
import { ButtonLink } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';
import { CourseThumbnail } from './CourseThumbnail';
import { cn } from '../../lib/cn';

export const lessonTypeIcon = { video: PlayCircle, reading: BookOpenText, quiz: FileQuestion } as const;

interface ContinueCardProps {
  item: InProgress;
  /** Device the learner last used (mocked cross-device sync line for Grace). */
  lastDevice?: 'laptop' | 'phone';
  /** Whether "Continue lesson" is the screen's primary action. */
  primary?: boolean;
  /** A related next step (e.g. "Week 4 quiz is due Mon") shown inside the card instead of a separate banner. */
  note?: string;
  className?: string;
}

/**
 * "Continue where you left off": the exact lesson, what it is, how long, and
 * progress in words. Always answers "what do I do now?".
 */
export function ContinueCard({ item, lastDevice, primary = true, note, className }: ContinueCardProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const { course, progress, resume } = item;
  const TypeIcon = lessonTypeIcon[resume.lesson.type];
  const left = progress.modulesTotal - progress.modulesDone;
  const DeviceIcon = lastDevice === 'laptop' ? Laptop : Smartphone;

  return (
    <section
      aria-labelledby={headingId}
      className={cn('flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 shadow-card md:flex-row md:items-center md:gap-6 md:p-6', className)}
    >
      <CourseThumbnail category={course.category} iconSize="sm" className="hidden h-24 w-24 shrink-0 rounded-md sm:flex" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-xs font-semibold text-accent-strong">{t('continue.eyebrow')}</p>
        <h2 id={headingId} className="text-lg font-bold">
          {course.title}
        </h2>
        <p className="flex items-start gap-2 text-sm text-ink-secondary">
          <TypeIcon aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {t('continue.lesson', {
              number: resume.number,
              title: resume.lesson.title,
              minutes: resume.lesson.minutes,
            })}
          </span>
        </p>
        <ProgressBar
          size="sm"
          value={progress.percent}
          label={t('continue.progressLabel', { course: course.title })}
          valueText={t('progress.modulesDone', { done: progress.modulesDone, total: progress.modulesTotal })}
          className="mt-1"
        />
        <p className="text-sm text-ink-muted">
          {t('progress.summaryLine', {
            done: t('progress.modulesDone', { done: progress.modulesDone, total: progress.modulesTotal }),
            left: t('progress.leftWithTime', { count: left, minutes: progress.minutesLeft }),
          })}
        </p>
        {note && (
          <p className="mt-1 flex items-start gap-2 rounded-md bg-surface-canvas px-3 py-2 text-sm text-ink-secondary">
            <CalendarClock aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span>{note}</span>
          </p>
        )}
        {lastDevice && (
          <p className="flex items-center gap-1 text-xs text-ink-muted">
            <DeviceIcon aria-hidden className="h-3.5 w-3.5 shrink-0" />
            {t(`continue.synced.${lastDevice}`)}
          </p>
        )}
      </div>
      <ButtonLink
        to={lessonPath(course.id, resume)}
        variant={primary ? 'primary' : 'secondary'}
        icon={PlayCircle}
        className="md:shrink-0"
      >
        {t('continue.cta')}
      </ButtonLink>
    </section>
  );
}
