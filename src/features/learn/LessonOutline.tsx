import { useId } from 'react';
import { Link } from 'react-router';
import { Check, CheckCircle2 } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { SegmentedProgress } from '../../components/ui/ProgressBar';
import type { Course } from '../../data/types';
import { allLessons, courseProgress } from '../../lib/progress';
import { lessonPath } from '../../lib/recommend';
import { cn } from '../../lib/cn';

interface LessonOutlineProps {
  course: Course;
  completed: readonly string[];
  currentKey: string;
  /** Inside a sheet: no tile chrome, no repeated course title. */
  bare?: boolean;
}

/**
 * Course outline beside the lesson (reference: Lesson): weeks in order. Finished weeks collapse
 * to "Done"; open weeks list their lessons, with the current one marked (aria-current="step").
 */
export function LessonOutline({ course, completed, currentKey, bare }: LessonOutlineProps) {
  const { t } = useTranslation();
  const id = useId();
  const done = new Set(completed);
  const p = courseProgress(course, completed);
  const refs = allLessons(course);
  const summary = t('lesson.outline.completed', { done: p.modulesDone, total: p.modulesTotal });

  return (
    <nav aria-labelledby={id} className={cn('flex flex-col gap-6', !bare && 'rounded-xl bg-surface p-6')}>
      <div className="flex flex-col gap-2">
        <h2 id={id} className={cn(bare ? 'sr-only' : 'text-base font-bold')}>
          {t('lesson.outline.title')}
        </h2>
        <p className="text-sm font-semibold text-ink-muted">{summary}</p>
        <SegmentedProgress total={p.modulesTotal} done={p.modulesDone} size="sm" label={t('lesson.outline.title')} valueText={summary} />
      </div>

      <ol className="flex flex-col gap-5">
        {course.modules.map((m) => {
          const lessons = refs.filter((r) => r.module.id === m.id);
          const weekDone = lessons.every((r) => done.has(r.key));
          const holdsCurrent = lessons.some((r) => r.key === currentKey);
          return (
            <li key={m.id} className="flex flex-col gap-2">
              <p className="flex items-start justify-between gap-3 px-1 text-sm font-bold leading-5">
                <span>{t('lesson.eyebrow', { week: m.week, module: m.title })}</span>
                {weekDone && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-success-strong">
                    <CheckCircle2 aria-hidden className="h-4 w-4" />
                    {t('course.module.done')}
                  </span>
                )}
              </p>
              {(!weekDone || holdsCurrent) && (
                <ol className="flex flex-col gap-1">
                  {lessons.map((l) => {
                    const isDone = done.has(l.key);
                    const isCurrent = l.key === currentKey;
                    return (
                      <li key={l.key}>
                        <Link
                          to={lessonPath(course.id, l)}
                          aria-current={isCurrent ? 'step' : undefined}
                          className={cn(
                            'flex min-h-12 items-center gap-3 rounded-md px-3 py-3 text-sm leading-5 transition-colors duration-fast',
                            isCurrent ? 'bg-accent-soft font-bold text-accent-strong' : 'text-ink-secondary hover:bg-surface-canvas',
                          )}
                        >
                          <span
                            aria-hidden
                            className={cn(
                              'flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                              isDone ? 'bg-success text-ink-inverse' : isCurrent ? 'border-2 border-accent' : 'border-1.5 border-line-strong',
                            )}
                          >
                            {isDone && <Check className="h-3 w-3" strokeWidth={3} />}
                          </span>
                          <span className="min-w-0 flex-1">
                            {l.lesson.title}
                            {isDone && <span className="sr-only"> {t('course.module.done')}</span>}
                          </span>
                          <span className="shrink-0 text-xs text-ink-muted">{t('duration.minutesShort', { count: l.lesson.minutes })}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
