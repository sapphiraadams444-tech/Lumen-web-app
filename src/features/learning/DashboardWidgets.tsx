import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Award, Flame, Lightbulb } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/ui/Card';
import { ProgressBar, SegmentedProgress } from '../../components/ui/ProgressBar';
import { Badge } from '../../components/ui/Badge';
import { ButtonLink } from '../../components/ui/Button';
import { CourseThumbnail } from '../../components/course/CourseThumbnail';
import { useDuration } from '../../components/course/useDuration';
import { getCategory } from '../../data/categories';
import { getCourse } from '../../data/courses';
import type { Course } from '../../data/types';
import { dayKey, type LearnerState } from '../../data/seed';
import { useFormat } from '../../i18n/format';
import { allLessons, type CourseProgress } from '../../lib/progress';
import { inProgressCourses, lessonPath, type InProgress } from '../../lib/recommend';
import { useNow } from '../../hooks/useNow';

const DAY_MS = 86_400_000;

function TileLabel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-sm font-bold text-ink-muted">
      {children}
    </h2>
  );
}

/**
 * The one next step on My learning (reference: Main): an indigo hero with progress in modules,
 * what's up next (with any deadline merged in) and the screen's single primary action.
 */
export function NextStepHero({ item, note, lastDevice }: { item: InProgress; note?: string; lastDevice?: 'laptop' | 'phone' }) {
  const { t } = useTranslation();
  const id = useId();
  const { course, progress, resume } = item;
  const left = progress.modulesTotal - progress.modulesDone;
  const upNext = t('dashboard.hero.upNext', { number: resume.number, title: resume.lesson.title, minutes: resume.lesson.minutes });
  const done = t('progress.modulesDone', { done: progress.modulesDone, total: progress.modulesTotal });
  return (
    <section aria-labelledby={id} className="adire flex flex-col gap-8 rounded-xl bg-accent px-6 py-8 text-ink-inverse md:px-10 md:py-12 lg:flex-row lg:items-end lg:gap-12">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <p className="text-sm font-semibold text-accent-muted">{t('dashboard.hero.eyebrow', { course: course.title })}</p>
        <h2 id={id} className="text-2xl text-ink-inverse md:text-3xl">
          {t('progress.toCertificate', { count: left })}
        </h2>
        <p className="max-w-prose leading-7 text-accent-soft">{note ? t('dashboard.hero.withNote', { upNext, note }) : upNext}</p>
        <div className="flex max-w-md flex-col gap-3 pt-3">
          <SegmentedProgress
            total={progress.modulesTotal}
            done={progress.modulesDone}
            tone="inverse"
            size="lg"
            label={t('continue.progressLabel', { course: course.title })}
            valueText={done}
          />
          <p className="text-sm font-semibold text-accent-muted">
            {t('dashboard.hero.meta', {
              done,
              minutes: progress.minutesLeft,
              device: lastDevice ? t(`dashboard.hero.device.${lastDevice}`) : '',
            })}
          </p>
        </div>
      </div>
      <ButtonLink to={lessonPath(course.id, resume)} variant="inverse" size="lg" iconEnd={ArrowRight} className="self-start lg:self-auto">
        {t('continue.cta')}
      </ButtonLink>
    </section>
  );
}

export function WeeklyGoalCard({ state }: { state: LearnerState }) {
  const { t } = useTranslation();
  const f = useFormat();
  const id = useId();
  const goal = state.weeklyGoalHours;
  const reached = !!goal && state.weeklyDoneHours >= goal;
  return (
    <Card as="section" aria-labelledby={id} padding="sm" className="flex flex-col gap-3">
      <TileLabel id={id}>{t('dashboard.goal.title')}</TileLabel>
      {goal ? (
        <>
          <p className="font-display text-2xl font-extrabold tracking-tight xl:text-3xl">{t('dashboard.goal.big', { done: f.decimal(state.weeklyDoneHours), total: goal })}</p>
          <ProgressBar
            size="sm"
            value={(state.weeklyDoneHours / goal) * 100}
            label={t('dashboard.goal.title')}
            valueText={t('progress.hoursOf', { done: f.decimal(state.weeklyDoneHours), total: goal })}
          />
          <p className="text-sm text-ink-muted">
            {reached ? t('dashboard.goal.reached') : t('dashboard.goal.toGo', { hours: f.decimal(goal - state.weeklyDoneHours) })}
          </p>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-muted">{t('dashboard.goal.none')}</p>
          <Link to="/profile#learning" className="text-sm font-bold text-accent underline-offset-2 hover:underline">
            {t('dashboard.goal.set')}
          </Link>
        </>
      )}
    </Card>
  );
}

/** Streaks are earned, so they get celebration yellow. */
export function StreakCard({ state }: { state: LearnerState }) {
  const { t } = useTranslation();
  const id = useId();
  const now = useNow();
  const today = dayKey(new Date(now));
  const endsToday = state.lastActiveDay === today;
  return (
    <Card as="section" aria-labelledby={id} tone="celebrate" padding="sm" className="flex flex-col gap-2">
      <h2 id={id} className="text-sm font-bold">
        {t('dashboard.streak.title')}
      </h2>
      <p className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight text-ink xl:text-3xl">
        <Flame aria-hidden filled className="h-6 w-6 shrink-0" />
        {t('dashboard.streak.big', { count: state.streakDays })}
      </p>
      <p className="text-sm">{endsToday ? t('dashboard.streak.doneToday') : t('dashboard.streak.keepItGoing')}</p>
    </Card>
  );
}

/** Lite mode savings in celebration yellow (references: Downloads, My learning Lite pill). */
export function DataSavedCard({ state }: { state: LearnerState }) {
  const { t } = useTranslation();
  const f = useFormat();
  const id = useId();
  return (
    <Card as="section" aria-labelledby={id} tone="celebrate" padding="sm" className="flex flex-col gap-2">
      <h2 id={id} className="text-sm font-bold">
        {t('dashboard.data.titleWeek')}
      </h2>
      <p className="font-display text-4xl font-extrabold tracking-tight text-ink">{t('dashboard.data.mb', { mb: f.decimal(state.dataSavedMb) })}</p>
      <p className="text-sm">{t('dashboard.data.offHint')}</p>
    </Card>
  );
}

export function DeadlinesCard({ state }: { state: LearnerState }) {
  const { t } = useTranslation();
  const now = useNow();
  const f = useFormat();
  const id = useId();
  const items = state.deadlines
    .map((d) => {
      const course = getCourse(d.courseId);
      const ref = course && allLessons(course).find((l) => l.key === d.lessonKey);
      return course && ref ? { d, course, ref, days: Math.ceil((new Date(d.due).getTime() - now) / DAY_MS) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.days - b.days);

  return (
    <Card as="section" aria-labelledby={id} padding="sm" className="flex flex-col gap-3">
      <TileLabel id={id}>{t('dashboard.deadlines.title')}</TileLabel>
      {items.length === 0 ? (
        <p className="text-sm text-ink-muted">{t('dashboard.deadlines.none')}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {items.slice(0, 2).map(({ d, course, ref, days }) => {
              const tint = getCategory(course.category).color;
              const weekday = f.date(d.due, 'weekdayShort');
              const day = f.date(d.due, 'dayNumber');
              return (
                <li key={d.id}>
                  <Link to={lessonPath(course.id, ref)} className="group flex items-center gap-3">
                    {/* The date block wears the course's category tint: it belongs to that course. */}
                    <span aria-hidden className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-lg" style={{ background: tint.bg, color: tint.ink }}>
                      <span className="text-xs font-bold uppercase">{weekday}</span>
                      <span className="font-display text-xl font-extrabold leading-6">{day}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block font-bold group-hover:text-accent group-hover:underline">{ref.lesson.title}</span>
                      <span className="block text-sm text-ink-muted">
                        {t('dashboard.deadlines.line', {
                          course: course.title,
                          when: days <= 0 ? t('dashboard.deadlines.dueToday') : t('dashboard.deadlines.dueIn', { count: days }),
                          minutes: ref.lesson.minutes,
                        })}
                      </span>
                      <span className="sr-only">{f.date(d.due, 'long')}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {items.length === 1 && <p className="text-sm text-ink-muted">{t('dashboard.deadlines.nothingElse')}</p>}
        </>
      )}
    </Card>
  );
}

/** One course in "Your courses": thumbnail, progress in modules and time, a segmented bar and Resume. */
export function CourseProgressRow({
  course,
  progress,
  completedOn,
  hasCertificate,
}: {
  course: Course;
  progress: CourseProgress;
  completedOn?: string;
  hasCertificate?: boolean;
}) {
  const { t } = useTranslation();
  const duration = useDuration();
  const left = progress.modulesTotal - progress.modulesDone;
  const done = t('progress.modulesDone', { done: progress.modulesDone, total: progress.modulesTotal });
  return (
    <li>
      <Link
        to={`/learning/${course.id}`}
        className="flex items-center gap-4 rounded-xl bg-surface p-3 pr-5 transition-transform duration-base ease-lumen hover:-translate-y-0.5"
      >
        <CourseThumbnail category={course.category} iconSize="sm" className="h-14 w-14 shrink-0 rounded-lg" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-bold">{course.title}</span>
          <span className="text-sm text-ink-muted">
            {progress.complete
              ? t('dashboard.row.completed', { category: t(`categories.${course.category}`), date: completedOn ?? '' })
              : t('dashboard.row.meta', {
                  category: t(`categories.${course.category}`),
                  done: progress.modulesDone,
                  total: progress.modulesTotal,
                  left: t('dashboard.row.left', { count: left, duration: duration(progress.minutesLeft) }),
                })}
          </span>
          {hasCertificate && (
            <Badge tone="celebrate" icon={Award} className="w-fit">
              {t('dashboard.certificateReady')}
            </Badge>
          )}
        </span>
        {!progress.complete && (
          <span className="hidden w-40 shrink-0 md:block">
            <SegmentedProgress total={progress.modulesTotal} done={progress.modulesDone} size="sm" label={t('continue.progressLabel', { course: course.title })} valueText={done} />
          </span>
        )}
        <span className="inline-flex shrink-0 items-center gap-1 font-bold text-accent">
          <span className="max-sm:sr-only">{progress.complete ? t('dashboard.row.view') : t('dashboard.row.resume')}</span>
          <ArrowRight aria-hidden className="h-4 w-4" />
        </span>
      </Link>
    </li>
  );
}

export interface NextAction {
  /** The course this step is about (used to merge it into the hero). */
  courseId?: string;
  body: string;
  action: { to: string; label: string };
}

/**
 * The single "recommended next step": an urgent deadline beats the weekly goal,
 * which beats exploring.
 */
export function useNextAction(state: LearnerState): NextAction {
  const { t } = useTranslation();
  const now = useNow();
  const f = useFormat();
  const urgent = state.deadlines
    .map((d) => {
      const course = getCourse(d.courseId);
      const ref = course && allLessons(course).find((l) => l.key === d.lessonKey);
      return course && ref ? { d, course, ref, days: Math.ceil((new Date(d.due).getTime() - now) / DAY_MS) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null && x.days <= 3)
    .sort((a, b) => a.days - b.days)[0];
  const second = inProgressCourses(state)[1];

  if (urgent) {
    return {
      courseId: urgent.course.id,
      body: t('dashboard.next.deadline', { lesson: urgent.ref.lesson.title, date: f.date(urgent.d.due, 'weekday'), minutes: urgent.ref.lesson.minutes }),
      action: { to: lessonPath(urgent.course.id, urgent.ref), label: t('dashboard.next.deadlineAction') },
    };
  }
  if (state.weeklyGoalHours && state.weeklyDoneHours < state.weeklyGoalHours && second) {
    return {
      courseId: second.course.id,
      body: t('dashboard.next.goal', { hours: f.decimal(state.weeklyGoalHours - state.weeklyDoneHours), course: second.course.title }),
      action: { to: lessonPath(second.course.id, second.resume), label: t('dashboard.next.goalAction') },
    };
  }
  return { body: t('dashboard.next.explore'), action: { to: '/explore', label: t('dashboard.next.exploreAction') } };
}

/** Shown only when the next step is NOT about the course in the hero. Neutral and secondary. */
export function NextActionCard({ next }: { next: NextAction }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-xl bg-surface p-4 sm:flex-row sm:items-center md:px-5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft">
        <Lightbulb aria-hidden className="h-6 w-6 text-accent" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id={id} className="text-sm font-bold">
          {t('dashboard.next.title')}
        </h2>
        <p className="text-sm text-ink-secondary">{next.body}</p>
      </div>
      <ButtonLink to={next.action.to} size="sm" className="shrink-0">
        {next.action.label}
      </ButtonLink>
    </section>
  );
}
