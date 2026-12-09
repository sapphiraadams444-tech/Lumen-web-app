import { useId, useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2, ChevronDown, Lock } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import type { Course, Module } from '../../data/types';
import { lessonKey } from '../../lib/progress';
import { cn } from '../../lib/cn';
import { lessonTypeIcon } from './ContinueCard';
import { useDuration } from './useDuration';
import { isCourseComingSoon } from '../../shared/courseAvailability';

interface ModuleListProps {
  course: Course;
  /** Completed lesson keys, when the learner is enrolled. */
  completed?: readonly string[];
  /** Module ids open on first render. */
  defaultOpen?: string[];
  /** Show only these modules (e.g. "remaining" vs "completed" on the progress page). */
  modules?: Module[];
  /** Makes each lesson a link (enrolled learners). */
  lessonHref?: (moduleId: string, lessonId: string) => string;
  /** Not enrolled: lesson 1 gets a "Preview free" link to this path. */
  previewHref?: string;
  /** A paid course the learner hasn't enrolled in: every lesson but the free preview shows a padlock. */
  locked?: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Week-by-week accordion (references: CourseDetails, MobileCourse): a big week number,
 * lesson count and minutes up front; the open week lists its lessons on a paper panel.
 */
export function ModuleList({ course, completed = [], defaultOpen, modules, lessonHref, previewHref, locked = false }: ModuleListProps) {
  const { t } = useTranslation();
  const duration = useDuration();
  const baseId = useId();
  const [open, setOpen] = useState<string[]>(defaultOpen ?? [course.modules[0]?.id].filter(Boolean));
  const done = new Set(completed);
  const firstLessonKey = course.modules[0]?.lessons[0] ? lessonKey(course.modules[0].id, course.modules[0].lessons[0].id) : '';

  return (
    <ol className="flex flex-col gap-2">
      {(modules ?? course.modules).map((m) => {
        const isOpen = open.includes(m.id);
        const minutes = m.lessons.reduce((n, l) => n + l.minutes, 0);
        const doneCount = m.lessons.filter((l) => done.has(lessonKey(m.id, l.id))).length;
        const moduleDone = doneCount === m.lessons.length && m.lessons.length > 0;
        const hasPreview = !!previewHref && m.id === course.modules[0]?.id;
        // The padlock goes on a chapter when none of its lessons can be opened before enrolling.
        const moduleLocked = locked && !hasPreview;
        const panelId = `${baseId}-${m.id}`;
        return (
          <li key={m.id} className={cn('overflow-hidden rounded-lg', isOpen ? 'bg-surface-sunken' : 'border-1.5 border-line')}>
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen((o) => (isOpen ? o.filter((x) => x !== m.id) : [...o, m.id]))}
                data-focus-inset
                className="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left md:px-5"
              >
                <span aria-hidden className="w-8 shrink-0 font-display text-xl font-extrabold text-ink-muted">
                  {pad(m.week)}
                </span>
                <span className="sr-only">{t('course.module.week', { week: m.week })}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-1.5 font-bold text-ink">
                    {moduleLocked && <Lock aria-hidden className="h-4 w-4 shrink-0 text-ink-muted" />}
                    <span className="min-w-0">{m.title}</span>
                    {moduleLocked && <span className="sr-only">{t('course.module.locked')}</span>}
                  </span>
                  <span className="text-sm font-normal text-ink-muted">
                    {t('course.module.summary', { count: m.lessons.length, duration: duration(minutes) })}
                    {hasPreview && <span className="md:hidden">{t('course.module.previewNote')}</span>}
                  </span>
                </span>
                {moduleDone && (
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-success-strong">
                    <CheckCircle2 aria-hidden className="h-5 w-5" />
                    <span className="max-sm:sr-only">{t('course.module.done')}</span>
                  </span>
                )}
                <ChevronDown aria-hidden className={cn('h-5 w-5 shrink-0 text-ink-secondary transition-transform duration-fast', isOpen && 'rotate-180')} />
              </button>
            </h3>
            <div id={panelId} hidden={!isOpen} className="px-4 pb-3 md:px-5">
              <ol className="flex flex-col gap-1">
                {m.lessons.map((l) => {
                  const Icon = lessonTypeIcon[l.type];
                  const key = lessonKey(m.id, l.id);
                  const lessonDone = done.has(key);
                  const preview = hasPreview && key === firstLessonKey;
                  const lessonLocked = locked && !lessonDone && !preview;
                  return (
                    <li key={l.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-surface px-3 py-2 text-sm">
                      {lessonDone ? (
                        <CheckCircle2 aria-hidden className="h-5 w-5 shrink-0 text-success" />
                      ) : lessonLocked ? (
                        <Lock aria-hidden className="h-5 w-5 shrink-0 text-ink-muted" />
                      ) : (
                        <Icon aria-hidden className="h-5 w-5 shrink-0 text-ink-muted" />
                      )}
                      <span className="min-w-0 flex-1 basis-40 font-medium text-ink">
                        {lessonHref ? (
                          <Link to={lessonHref(m.id, l.id)} className="underline-offset-2 hover:text-accent hover:underline">
                            {l.title}
                          </Link>
                        ) : (
                          l.title
                        )}
                        <span className="sr-only">
                          {' '}
                          {t(`course.lessonType.${l.type}`)}
                          {lessonDone ? `, ${t('course.module.done')}` : ''}
                          {lessonLocked ? `, ${t('course.module.locked')}` : ''}
                        </span>
                      </span>
                      {preview && previewHref && (
                        <Link
                          to={previewHref}
                          aria-label={t('course.module.previewAria', { lesson: l.title })}
                          className="inline-flex min-h-11 shrink-0 items-center rounded-md px-2 font-bold text-accent underline-offset-2 hover:underline"
                        >
                          {t('course.module.preview')}
                        </Link>
                      )}
                      {(isCourseComingSoon(course) || l.mediaPending) && (
                        <span className="rounded-full bg-surface-sunken px-2 py-1 text-xs font-semibold text-ink-muted">
                          {t(isCourseComingSoon(course) ? 'course.comingSoon' : 'course.videoComingSoon')}
                        </span>
                      )}
                      <span className="shrink-0 text-ink-muted">{t('duration.minutes', { count: l.minutes })}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
