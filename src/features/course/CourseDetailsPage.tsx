import { useId, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, Award, CheckCircle2, Clock, Compass, Download, Star } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Avatar } from '../../components/ui/Avatar';
import { EmptyState } from '../../components/ui/EmptyState';
import { SegmentedProgress } from '../../components/ui/ProgressBar';
import { LoadingRegion, Skeleton, SkeletonText } from '../../components/ui/Skeleton';
import { ModuleList } from '../../components/course/ModuleList';
import { LanguageBadge } from '../../components/course/LanguageBadge';
import { useDuration } from '../../components/course/useDuration';
import { PageGate } from '../../components/feedback/PageStates';
import { getCategory } from '../../data/categories';
import { courseMinutes, getCourse, lessonCount } from '../../data/courses';
import type { Course } from '../../data/types';
import { splitInstalments, useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import { useSimulatedLoad } from '../../hooks/useSimulatedLoad';
import { allLessons, courseProgress } from '../../lib/progress';
import { lessonPath } from '../../lib/recommend';
import { cn } from '../../lib/cn';
import { usePublishHeight } from '../../hooks/usePublishHeight';
import { isCourseComingSoon } from '../../shared/courseAvailability';

/** The single enrol/continue action for this course, used by the enrol card and the sticky bar. */
function useCourseAction(course: Course) {
  const { t } = useTranslation();
  const { state } = useLearner();
  const enrolment = state.enrolments[course.id];
  if (isCourseComingSoon(course)) return { to: null, label: t('course.comingSoon'), progress: null };
  if (!enrolment) {
    return { to: `/enrol/${course.id}`, label: course.priceNaira === 0 ? t('courseDetails.cta.enrolFree') : t('courseDetails.cta.enrol'), progress: null };
  }
  const progress = courseProgress(course, enrolment.completedLessons);
  if (progress.complete) return { to: `/learning/${course.id}`, label: t('courseDetails.cta.certificate'), progress };
  return { to: lessonPath(course.id, progress.next!), label: t('courseDetails.cta.continue'), progress };
}

/** "Free / nothing to pay, ever" or "₦15,000 / or 3 × ₦5,000 · no extra charge". */
function Fee({ course, size = 'lg' }: { course: Course; size?: 'lg' | 'sm' }) {
  const { t } = useTranslation();
  const f = useFormat();
  const big = size === 'lg' ? 'font-display text-3xl font-extrabold tracking-tight' : 'font-display text-xl font-extrabold';
  if (isCourseComingSoon(course)) return <p className={big}>{t('course.comingSoon')}</p>;
  if (course.priceNaira === 0) {
    return (
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className={big}>{t('course.free')}</span>
        <span className="text-sm font-semibold text-ink-muted">{size === 'lg' ? t('courseDetails.freeForever') : t('courseDetails.noPaymentStep')}</span>
      </p>
    );
  }
  const [first] = splitInstalments(course.priceNaira, 3);
  return (
    <p className="flex flex-col">
      <span className={big}>{f.naira(course.priceNaira)}</span>
      {course.instalmentsAvailable && (
        <span className="text-sm font-semibold text-ink-muted">{t('courseDetails.instalmentsShort', { amount: f.naira(first) })}</span>
      )}
    </p>
  );
}

function YourProgress({ progress }: { progress: NonNullable<ReturnType<typeof useCourseAction>['progress']> }) {
  const { t } = useTranslation();
  const text = t('progress.modulesDone', { done: progress.modulesDone, total: progress.modulesTotal });
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-ink-muted">{t('courseDetails.yourProgress')}</p>
      <p className="font-display text-xl font-extrabold tracking-tight">
        {progress.complete ? t('progress.complete') : t('progress.toCertificate', { count: progress.modulesTotal - progress.modulesDone })}
      </p>
      <SegmentedProgress total={progress.modulesTotal} done={progress.modulesDone} label={t('courseDetails.yourProgress')} valueText={text} />
      <p className="text-sm text-ink-muted">{text}</p>
    </div>
  );
}

/** The Enrol card: the only card with a hard ink shadow (reference: CourseDetails, TabletCourse). */
function EnrolCard({ course }: { course: Course }) {
  const { t } = useTranslation();
  const action = useCourseAction(course);
  const free = course.priceNaira === 0;
  const items = [
    { icon: Clock, text: t('courseDetails.included.pace', { count: course.durationWeeks }) },
    { icon: Download, text: t('courseDetails.included.offline') },
    ...(course.certificate ? [{ icon: Award, text: t('courseDetails.included.certificate') }] : []),
  ];
  return (
    <div className="flex flex-col gap-4 rounded-xl border-2 border-ink bg-surface p-6 shadow-hard">
      {action.progress ? (
        <YourProgress progress={action.progress} />
      ) : (
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-ink-muted">{t('courseDetails.fee')}</p>
          <Fee course={course} />
        </div>
      )}
      {action.to ? (
        <ButtonLink to={action.to} variant="primary" size="lg" fullWidth iconEnd={ArrowRight}>{action.label}</ButtonLink>
      ) : (
        <Button disabled size="lg" fullWidth>{action.label}</Button>
      )}
      {!action.progress && (
        <p className="text-sm text-ink-muted">{isCourseComingSoon(course) ? t('course.comingSoonNote') : free ? t('courseDetails.freeNote') : t('courseDetails.paidNote')}</p>
      )}
      <ul className="flex flex-col gap-2 border-t border-line pt-4">
        {items.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-2 text-sm text-ink-secondary">
            <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Instructor({ course }: { course: Course }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-xl bg-surface p-6">
      <h2 id={id} className="text-sm font-bold text-ink-muted">
        {t('courseDetails.instructor')}
      </h2>
      <div className="flex items-center gap-3">
        <Avatar name={course.instructor.name} tone="sidebar" size="md" />
        <div className="min-w-0">
          <p className="font-bold">{course.instructor.name}</p>
          <p className="text-sm text-ink-muted">{course.instructor.title}</p>
        </div>
      </div>
      <p className="text-sm text-ink-secondary">{course.instructor.bio}</p>
    </section>
  );
}

/** Phones: a sticky bar with the fee and Enrol (replaces the bottom nav here; reference: MobileCourse). */
function StickyEnrolBar({ course }: { course: Course }) {
  const { t } = useTranslation();
  const action = useCourseAction(course);
  const ref = usePublishHeight<HTMLDivElement>('--action-bar-h');
  return (
    <div ref={ref} className="fixed inset-x-0 bottom-0 z-nav border-t border-line bg-surface px-4 pb-safe pt-3 md:hidden">
      <div className="flex items-center gap-4 pb-3">
        <div className="min-w-0 flex-1">
          {action.progress ? (
            <p className="text-sm font-semibold">{t('progress.modulesDone', { done: action.progress.modulesDone, total: action.progress.modulesTotal })}</p>
          ) : (
            <>
              <span className="sr-only">{t('courseDetails.fee')}</span>
              <Fee course={course} size="sm" />
            </>
          )}
        </div>
        {action.to ? (
          <ButtonLink to={action.to} variant="primary" iconEnd={ArrowRight} className="shrink-0">{action.label}</ButtonLink>
        ) : (
          <Button disabled className="shrink-0">{action.label}</Button>
        )}
      </div>
    </div>
  );
}

function DetailsSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-4">
      <Skeleton className="h-6 w-48" />
      <SkeletonText lines={3} />
      <Skeleton className="mt-4 h-6 w-40" />
      <Skeleton className="h-48 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
    </LoadingRegion>
  );
}

function Tile({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn('flex flex-col gap-4 rounded-xl bg-surface p-5 md:p-6', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="text-xl">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Stars({ rating }: { rating: number }) {
  return (
    <span aria-hidden className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} filled={i <= Math.round(rating)} className={cn('h-4 w-4', i <= Math.round(rating) ? 'text-ink' : 'text-line-strong')} />
      ))}
    </span>
  );
}

export default function CourseDetailsPage() {
  const { courseId = '' } = useParams();
  const { t } = useTranslation();
  const f = useFormat();
  const navigate = useNavigate();
  const { state } = useLearner();
  const course = getCourse(courseId);
  const { status, retry } = useSimulatedLoad(`course:${courseId}`);
  const duration = useDuration();

  if (!course) {
    return (
      <EmptyState
        icon={Compass}
        headingLevel="h1"
        title={t('courseDetails.notFound.title')}
        body={t('courseDetails.notFound.body')}
        action={
          <ButtonLink to="/explore" variant="primary">
            {t('courseDetails.notFound.action')}
          </ButtonLink>
        }
      />
    );
  }

  const enrolment = state.enrolments[course.id];
  const tint = getCategory(course.category).color;
  const firstLesson = allLessons(course)[0];
  const meta = [
    t(`course.level.${course.level}`),
    t('courseDetails.weeksHours', { weeks: t('course.weeks', { count: course.durationWeeks }), hours: t('courseDetails.hours', { count: course.totalHours }) }),
    t('courseDetails.lessons', { count: lessonCount(course) }),
    ...(course.certificate ? [t('course.certificate')] : []),
    t('courseDetails.ratingLine', { rating: f.rating(course.rating), count: course.reviewCount, formatted: f.number(course.reviewCount) }),
  ];

  // The header (title, summary, fee) shows instantly: the learner already saw it on the card
  // they tapped. Only the details below wait for the (simulated) network.
  return (
    <>
      <article className="flex flex-col gap-5 pb-24 md:pb-0">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/explore'))}
          className="-ml-2 inline-flex min-h-11 w-fit items-center gap-2 rounded-md px-2 font-bold text-ink hover:text-accent"
        >
          <ArrowLeft aria-hidden className="h-5 w-5" />
          {t('courseDetails.back')}
        </button>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-6">
          <div className="flex min-w-0 flex-col gap-5">
            {/* Hero in the course's own category tint (never indigo: that's for actions). */}
            <header className="flex flex-col gap-3 rounded-xl p-6 md:p-8" style={{ background: tint.bg }}>
              <span className="w-fit rounded-full px-3 py-1 text-xs font-bold text-ink-inverse" style={{ background: tint.ink }}>
                {t(`categories.${course.category}`)}
              </span>
              <h1 className="text-2xl md:text-3xl">{course.title}</h1>
              <p className="max-w-prose text-lg text-ink-secondary">{course.summary}</p>
              <ul className="flex flex-wrap gap-x-2 gap-y-1 text-sm font-semibold text-ink-secondary [&>li+li]:before:mr-2 [&>li+li]:before:content-['·']">
                {meta.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
              {/* Lessons come in these languages; the interface language is separate. */}
              <LanguageBadge languages={course.availableLanguages} className="bg-surface" />
            </header>

            {/* Tablet: the enrol card sits right under the hero (reference: TabletCourse). */}
            <div className="hidden md:block lg:hidden">
              <EnrolCard course={course} />
            </div>

            <PageGate status={status} onRetry={retry} skeleton={<DetailsSkeleton />} offlineTitle={t('offline.page.courseTitle')} headingLevel="h2">
              <div className="flex flex-col gap-5">
                <Tile title={t('courseDetails.objectives')}>
                  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {course.objectives.map((o) => (
                      <li key={o} className="flex items-start gap-2">
                        <CheckCircle2 aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                        <span>{o}</span>
                      </li>
                    ))}
                  </ul>
                </Tile>

                <Tile
                  title={t('courseDetails.content')}
                  aside={
                    <p className="text-sm text-ink-muted">
                      {t('courseDetails.contentSummary', {
                        weeks: t('course.weeks', { count: course.durationWeeks }),
                        lessons: t('courseDetails.lessons', { count: lessonCount(course) }),
                        duration: duration(courseMinutes(course)),
                      })}
                    </p>
                  }
                >
                  <ModuleList
                    course={course}
                    completed={enrolment?.completedLessons}
                    previewHref={!isCourseComingSoon(course) && !enrolment && firstLesson ? lessonPath(course.id, firstLesson) : undefined}
                    locked={!enrolment && course.priceNaira > 0}
                  />
                </Tile>

                <Tile
                  title={t('courseDetails.reviews.title')}
                  aside={
                    <p className="inline-flex items-center gap-1 text-sm">
                      <Star aria-hidden filled className="h-4 w-4 text-ink" />
                      <span className="font-bold">{f.rating(course.rating)}</span>
                      <span className="text-ink-muted">
                        {t('courseDetails.reviews.basedOn', { count: course.reviewCount, formatted: f.number(course.reviewCount) })}
                      </span>
                    </p>
                  }
                >
                  <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {course.reviews.slice(0, 2).map((r) => (
                      <li key={r.id} className="flex flex-col gap-3 rounded-lg bg-surface-sunken p-4">
                        <div>
                          <Stars rating={r.rating} />
                          <span className="sr-only">{t('courseDetails.reviews.stars', { count: r.rating })}</span>
                        </div>
                        <p className="text-ink-secondary">{t('courseDetails.reviews.quote', { text: r.text })}</p>
                        <p className="text-sm font-semibold text-ink-muted">
                          {t('courseDetails.reviews.byline', { author: r.author, date: f.date(r.date, 'monthYear') })}
                        </p>
                      </li>
                    ))}
                  </ul>
                </Tile>

                {/* Phones and tablets: the instructor after the content. */}
                <div className="lg:hidden">
                  <Instructor course={course} />
                </div>
              </div>
            </PageGate>
          </div>

          <aside aria-label={t('courseDetails.enrolCardLabel')} className="hidden lg:block">
            <div className="sticky top-6 flex flex-col gap-4">
              <EnrolCard course={course} />
              <Instructor course={course} />
            </div>
          </aside>
        </div>
      </article>
      <StickyEnrolBar course={course} />
    </>
  );
}
