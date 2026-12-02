import { useId } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, Award, Check, CheckCircle2, Download, Flame, Lock } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { SegmentedProgress } from '../../components/ui/ProgressBar';
import { lessonTypeIcon } from '../../components/course/ContinueCard';
import { NotFound } from '../errors/pages';
import { getCategory } from '../../data/categories';
import { getCourse } from '../../data/courses';
import { dayKey } from '../../data/seed';
import { useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import { useNow } from '../../hooks/useNow';
import { allLessons, courseProgress, lessonKey } from '../../lib/progress';
import { lessonPath } from '../../lib/recommend';
import { cn } from '../../lib/cn';

/**
 * Per-course progress (references: Progress, MobileProgress). Progress in modules and time, a
 * dedicated next-activity card, deadlines tagged on the lesson itself, finished weeks collapsed,
 * and a locked certificate that says exactly what unlocks it.
 */
export default function CourseProgressPage() {
  const { courseId = '' } = useParams();
  const { t } = useTranslation();
  const f = useFormat();
  const now = useNow();
  const { state } = useLearner();
  const remainingId = useId();
  const doneId = useId();
  const course = getCourse(courseId);
  if (!course) return <NotFound />;
  const enrolment = state.enrolments[course.id];
  if (!enrolment) return <Navigate to={`/courses/${course.id}`} replace />;

  const tint = getCategory(course.category).color;
  const p = courseProgress(course, enrolment.completedLessons);
  const done = new Set(enrolment.completedLessons);
  const isModuleDone = (m: (typeof course.modules)[number]) => m.lessons.every((l) => done.has(lessonKey(m.id, l.id)));
  const remaining = course.modules.filter((m) => !isModuleDone(m));
  const completed = course.modules.filter(isModuleDone);
  const left = p.modulesTotal - p.modulesDone;
  const certificate = state.certificates.find((c) => c.courseId === course.id);
  const deadline = state.deadlines.find((d) => d.courseId === course.id);
  const refs = allLessons(course);
  const deadlineRef = deadline ? refs.find((r) => r.key === deadline.lessonKey) : undefined;
  const downloads = Object.values(state.downloads).filter((d) => d.courseId === course.id);
  const downloadedMb = downloads.reduce((n, d) => n + d.sizeMb, 0);
  const studiedToday = state.lastActiveDay === dayKey(new Date(now));
  const lastWeek = course.modules[course.modules.length - 1]?.week ?? 1;
  const modulesDone = t('progress.modulesDone', { done: p.modulesDone, total: p.modulesTotal });

  return (
    <div className="flex flex-col gap-6">
      <Link to="/learning" className="-ml-2 inline-flex min-h-11 w-fit items-center gap-2 rounded-md px-2 font-bold text-ink hover:text-accent">
        <ArrowLeft aria-hidden className="h-5 w-5" />
        {t('nav.learning')}
      </Link>

      {/* Hero in the course's category tint, with the next activity as its own card. */}
      <section className="flex flex-col gap-6 rounded-xl p-6 md:p-8 lg:flex-row lg:items-end" style={{ background: tint.bg }}>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-sm font-bold" style={{ color: tint.ink }}>
            {t(`categories.${course.category}`)}
          </p>
          <h1 className="text-2xl md:text-3xl">{course.title}</h1>
          <p className="font-display text-xl font-extrabold tracking-tight md:text-3xl">
            {p.complete ? t('progressPage.complete') : t('progress.toCertificate', { count: left })}
          </p>
          <p className="text-ink-secondary">
            {p.complete
              ? t('progressPage.completeBody')
              : t('progressPage.lessonsLeft', { done: p.lessonsDone, total: p.lessonsTotal, minutes: p.minutesLeft })}
          </p>
          <SegmentedProgress
            total={p.modulesTotal}
            done={p.modulesDone}
            size="lg"
            ink={tint.ink}
            label={t('continue.progressLabel', { course: course.title })}
            valueText={modulesDone}
            className="mt-2 max-w-md"
          />
        </div>

        <div className="flex flex-col gap-3 rounded-lg bg-surface p-5 lg:w-80">
          {p.complete ? (
            <>
              <p className="text-sm font-bold text-ink-muted">{t('progressPage.summaryLabel')}</p>
              <p className="font-bold">{t('progressPage.completeBody')}</p>
              {certificate ? (
                <ButtonLink to={`/certificates/${certificate.id}`} variant="primary" icon={Award}>
                  {t('progressPage.viewCertificate')}
                </ButtonLink>
              ) : (
                <ButtonLink to="/explore" variant="primary">
                  {t('progressPage.findNext')}
                </ButtonLink>
              )}
            </>
          ) : (
            p.next && (
              <>
                <p className="text-sm font-bold text-ink-muted">{t('progressPage.nextActivity')}</p>
                <p className="font-bold">{t('progressPage.nextLesson', { number: p.next.number, title: p.next.lesson.title })}</p>
                <p className="text-sm text-ink-muted">
                  {deadlineRef && deadlineRef.key !== p.next.key
                    ? t('progressPage.nextMetaThen', {
                        type: t(`course.lessonType.${p.next.lesson.type}`),
                        minutes: p.next.lesson.minutes,
                        lesson: deadlineRef.lesson.title,
                        date: f.date(deadline!.due, 'weekday'),
                      })
                    : t('lesson.meta', { type: t(`course.lessonType.${p.next.lesson.type}`), minutes: p.next.lesson.minutes })}
                </p>
                <ButtonLink to={lessonPath(course.id, p.next)} variant="primary" iconEnd={ArrowRight}>
                  {t('continue.cta')}
                </ButtonLink>
              </>
            )
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          {remaining.length > 0 && (
            <section aria-labelledby={remainingId} className="flex flex-col gap-4 rounded-xl bg-surface p-5 md:p-6">
              <h2 id={remainingId} className="text-xl">
                {t('progressPage.remaining', { count: remaining.length })}
              </h2>
              {remaining.map((m) => (
                <div key={m.id} className="flex flex-col gap-2">
                  <h3 className="text-sm font-bold text-ink-muted">{t('lesson.eyebrow', { week: m.week, module: m.title })}</h3>
                  <ol className="flex flex-col gap-1">
                    {m.lessons.map((l) => {
                      const key = lessonKey(m.id, l.id);
                      const ref = refs.find((r) => r.key === key)!;
                      const isDone = done.has(key);
                      const isNext = p.next?.key === key;
                      const isDue = deadline?.lessonKey === key;
                      const Icon = lessonTypeIcon[l.type];
                      return (
                        <li key={key}>
                          <Link
                            to={lessonPath(course.id, ref)}
                            className={cn(
                              'flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 transition-colors duration-fast hover:bg-surface-canvas',
                              isNext && 'bg-accent-soft/60',
                            )}
                          >
                            <span
                              aria-hidden
                              className={cn(
                                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                                isDone ? 'bg-success text-ink-inverse' : isNext ? 'border-2 border-accent' : 'border-1.5 border-line-strong',
                              )}
                            >
                              {isDone && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                            </span>
                            <Icon aria-hidden className="h-5 w-5 shrink-0 text-ink-muted" />
                            <span className="min-w-0 flex-1 basis-40 font-semibold">
                              {l.title}
                              {isDone && <span className="sr-only"> {t('course.module.done')}</span>}
                            </span>
                            {isNext && (
                              <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-bold text-accent-strong">{t('progress.upNext')}</span>
                            )}
                            {/* The deadline sits on the lesson, in the course's own tint. */}
                            {isDue && deadline && (
                              <span className="rounded-full px-3 py-1 text-xs font-bold" style={{ background: tint.bg, color: tint.ink }}>
                                {t('progressPage.dueTag', { date: f.date(deadline.due, 'weekday') })}
                              </span>
                            )}
                            <span className="shrink-0 text-sm text-ink-muted">{t('duration.minutes', { count: l.minutes })}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ))}
            </section>
          )}

          {completed.length > 0 && (
            <section aria-labelledby={doneId} className="flex flex-col gap-3">
              <h2 id={doneId} className="text-xl">
                {t('progressPage.completed', { count: completed.length })}
              </h2>
              <ul className="flex flex-col gap-2">
                {completed.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 rounded-lg bg-surface p-3 pr-5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-ink-inverse">
                      <Check aria-hidden className="h-4 w-4" strokeWidth={3} />
                    </span>
                    <span className="min-w-0 flex-1 font-bold">{t('lesson.eyebrow', { week: m.week, module: m.title })}</span>
                    <span className="shrink-0 text-sm text-ink-muted">{t('progressPage.weekDone', { count: m.lessons.length })}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside aria-label={t('progressPage.sideLabel')} className="flex flex-col gap-4">
          <Card as="section" padding="sm" className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-sunken">
                {certificate ? <Award aria-hidden className="h-5 w-5 text-ink" filled /> : <Lock aria-hidden className="h-5 w-5 text-ink" />}
              </span>
              <h2 className="text-base font-bold">{t('progressPage.certTitle')}</h2>
            </div>
            {certificate ? (
              <Link to={`/certificates/${certificate.id}`} className="font-bold text-accent underline-offset-4 hover:underline">
                {t('progressPage.viewCertificate')}
              </Link>
            ) : (
              <p className="text-sm text-ink-secondary">{t('progressPage.certLocked', { week: lastWeek })}</p>
            )}
          </Card>

          {state.streakDays > 0 && (
            <Card as="section" tone="celebrate" padding="sm" className="flex flex-col gap-1">
              <h2 className="text-sm font-bold">{t('dashboard.streak.title')}</h2>
              <p className="flex items-center gap-2 font-display text-2xl font-extrabold text-ink">
                <Flame aria-hidden filled className="h-6 w-6 shrink-0" />
                {t('dashboard.streak.big', { count: state.streakDays })}
              </p>
              <p className="text-sm">
                {studiedToday || !p.next
                  ? t('dashboard.streak.doneToday')
                  : t('progressPage.streakNext', { number: p.next.number, count: state.streakDays + 1 })}
              </p>
            </Card>
          )}

          <Card as="section" padding="sm" className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-ink-muted">{t('progressPage.offlineTitle')}</h2>
            <p className="text-sm text-ink-secondary">
              {downloads.length
                ? t('progressPage.offlineSaved', { count: downloads.length, size: f.decimal(downloadedMb) })
                : t('progressPage.offlineNone')}
            </p>
            <Link to="/downloads" className="inline-flex min-h-11 items-center gap-2 font-bold text-accent underline-offset-4 hover:underline">
              <Download aria-hidden className="h-5 w-5" />
              {t('progressPage.manageDownloads')}
            </Link>
          </Card>

          {p.complete && (
            <p className="flex items-center gap-2 text-sm font-semibold text-success-strong">
              <CheckCircle2 aria-hidden className="h-5 w-5" />
              {t('progressPage.completeBody')}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
