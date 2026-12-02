import { useId } from 'react';
import { useSearchParams } from 'react-router';
import { Award, BookOpen, Compass } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Tabs, TabPanel } from '../../components/ui/Tabs';
import { EmptyState } from '../../components/ui/EmptyState';
import { ButtonLink } from '../../components/ui/Button';
import { LoadingRegion, Skeleton } from '../../components/ui/Skeleton';
import { CourseRow } from '../../components/course/CourseRow';
import { PageGate } from '../../components/feedback/PageStates';
import { PageHeader } from '../../components/layout/PageHeader';
import { getCourse } from '../../data/courses';
import { useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import { useOnline } from '../../state/network';
import { useSimulatedLoad } from '../../hooks/useSimulatedLoad';
import { courseProgress } from '../../lib/progress';
import { freeCourses, inProgressCourses } from '../../lib/recommend';
import { DownloadsList } from './DownloadsList';
import { CourseProgressRow, DeadlinesCard, NextActionCard, NextStepHero, StreakCard, WeeklyGoalCard, useNextAction } from './DashboardWidgets';

type TabId = 'progress' | 'completed' | 'downloads';
const TABS: TabId[] = ['progress', 'completed', 'downloads'];

/**
 * My learning (references: Main, MobileLearning, TabletLearning). One next step as an indigo hero
 * (a deadline for that course is merged into it), the week in three tiles, then your courses.
 */
export default function DashboardPage() {
  const { t } = useTranslation();
  const f = useFormat();
  const tabsId = useId();
  const coursesId = useId();
  const online = useOnline();
  const [params, setParams] = useSearchParams();
  const { state } = useLearner();
  const { status, retry } = useSimulatedLoad('learning');

  const tabParam = params.get('tab') as TabId | null;
  const tab: TabId = tabParam && TABS.includes(tabParam) ? tabParam : online ? 'progress' : 'downloads';
  const setTab = (id: TabId) => setParams({ tab: id }, { replace: true });

  const inProgress = inProgressCourses(state);
  const completed = Object.values(state.enrolments)
    .map((e) => ({ e, course: getCourse(e.courseId)! }))
    .filter(({ course }) => course)
    .map(({ e, course }) => ({ e, course, progress: courseProgress(course, e.completedLessons) }))
    .filter((x) => x.progress.complete);
  const hasCourses = Object.keys(state.enrolments).length > 0;
  // One next step on this screen: if the recommendation is about the hero's course, it merges in.
  const next = useNextAction(state);
  const mergeNext = !!inProgress[0] && next.courseId === inProgress[0].course.id;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('nav.learning')} search />

      <PageGate
        status={status}
        onRetry={retry}
        needsNetwork={false}
        skeleton={
          <LoadingRegion className="flex flex-col gap-4">
            <Skeleton className="h-56 w-full rounded-xl" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Skeleton className="h-32 rounded-xl" />
              <Skeleton className="h-32 rounded-xl" />
              <Skeleton className="h-32 rounded-xl" />
            </div>
            <Skeleton className="h-20 w-full rounded-xl" />
          </LoadingRegion>
        }
      >
        {!hasCourses ? (
          <>
            <EmptyState
              framed
              icon={BookOpen}
              title={t('dashboard.empty.title')}
              body={t('dashboard.empty.body')}
              action={
                <ButtonLink to="/explore" variant="primary">
                  {t('dashboard.empty.action')}
                </ButtonLink>
              }
            />
            <CourseRow title={t('home.rows.free')} subtitle={t('home.rows.freeSubtitle')} courses={freeCourses(state)} />
          </>
        ) : (
          <div className="flex flex-col gap-6">
            {inProgress[0] && <NextStepHero item={inProgress[0]} lastDevice={state.lastDevice} note={mergeNext ? next.body : undefined} />}
            {!mergeNext && <NextActionCard next={next} />}

            <div aria-label={t('dashboard.statsLabel')} role="group" className="grid grid-cols-2 gap-4 md:grid-cols-3">
              <WeeklyGoalCard state={state} />
              <StreakCard state={state} />
              <div className="col-span-2 md:col-span-1">
                <DeadlinesCard state={state} />
              </div>
            </div>

            <section aria-labelledby={coursesId} className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id={coursesId} className="text-xl">
                  {t('dashboard.coursesLabel')}
                </h2>
                <Tabs<TabId>
                  idBase={tabsId}
                  label={t('dashboard.coursesLabel')}
                  value={tab}
                  onChange={setTab}
                  tabs={[
                    { id: 'progress', label: t('learning.tabs.inProgress'), count: inProgress.length },
                    { id: 'completed', label: t('learning.tabs.completed'), count: completed.length },
                    { id: 'downloads', label: t('learning.tabs.downloads'), count: Object.keys(state.downloads).length },
                  ]}
                />
              </div>
              <TabPanel idBase={tabsId} id="progress" active={tab === 'progress'}>
                {inProgress.length ? (
                  <ul className="flex flex-col gap-3">
                    {inProgress.map(({ course, progress }) => (
                      <CourseProgressRow key={course.id} course={course} progress={progress} />
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    framed
                    icon={BookOpen}
                    headingLevel="h3"
                    title={t('dashboard.noneInProgress.title')}
                    body={t('dashboard.noneInProgress.body')}
                    action={<ButtonLink to="/explore">{t('dashboard.empty.action')}</ButtonLink>}
                  />
                )}
              </TabPanel>
              <TabPanel idBase={tabsId} id="completed" active={tab === 'completed'}>
                {completed.length ? (
                  <ul className="flex flex-col gap-3">
                    {completed.map(({ course, progress, e }) => (
                      <CourseProgressRow
                        key={course.id}
                        course={course}
                        progress={progress}
                        completedOn={f.date(e.lastStudiedAt ?? e.enrolledAt, 'medium')}
                        hasCertificate={state.certificates.some((c) => c.courseId === course.id)}
                      />
                    ))}
                  </ul>
                ) : (
                  <EmptyState framed icon={Award} headingLevel="h3" title={t('dashboard.noneCompleted.title')} body={t('dashboard.noneCompleted.body')} />
                )}
              </TabPanel>
              <TabPanel idBase={tabsId} id="downloads" active={tab === 'downloads'}>
                <DownloadsList headingLevel="h3" />
              </TabPanel>
              <ButtonLink to="/explore" icon={Compass} className="self-start">
                {t('dashboard.findNew')}
              </ButtonLink>
            </section>
          </div>
        )}
      </PageGate>
    </div>
  );
}
