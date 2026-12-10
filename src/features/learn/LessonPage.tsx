import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, Award, Check, CheckCircle2, CloudOff, Eye, ListChecks, RotateCcw, X } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { SegmentedProgress } from '../../components/ui/ProgressBar';
import { EmptyState } from '../../components/ui/EmptyState';
import { BottomSheet } from '../../components/ui/Dialog';
import { useToast } from '../../components/ui/Toast';
import { LiteModePill } from '../../components/layout/LiteModeToggle';
import { LanguageSwitcher } from '../../components/layout/LanguageSwitcher';
import { OfflineBanner } from '../../components/layout/OfflineBanner';
import { DownloadButton } from '../../components/course/DownloadButton';
import { NotFound } from '../errors/pages';
import { getCourse } from '../../data/courses';
import type { Course } from '../../data/types';
import { useLessonPackage } from '../../offline/lessons';
import { idb } from '../../offline/idb';
import { StructuredLesson } from './StructuredLesson';
import { newId, useLearner } from '../../state/learner';
import { useSettings } from '../../state/settings';
import { useOnline } from '../../state/network';
import { readJSON, writeJSON } from '../../state/storage';
import { allLessons, courseProgress, lessonKey, type LessonRef } from '../../lib/progress';
import { LessonNotes } from './LessonNotes';
import { lessonPath } from '../../lib/recommend';
import { QuizLesson, ReadingLesson, VideoLesson } from './LessonContent';
import { usePublishHeight } from '../../hooks/usePublishHeight';
import { LessonOutline } from './LessonOutline';
import { localizeLessonPackage } from '../../i18n/content';

/** The 3D Arduino workbench (three.js) loads only when an Arduino lesson opens. */
const ArduinoWorkbench = lazy(() => import('../arduino/workbench/ArduinoWorkbench'));

/** Lessons whose Lite-mode data saving has been counted this session. */
const SAVED_KEY = 'data-saved-lessons';

interface HeaderProps {
  course: Course;
  ref_: LessonRef;
  total: number;
  lessonsDone: number;
  closeTo: string;
  onOutline?: () => void;
}

/** White bar on paper (references: Lesson, MobileLesson): way out, where you are, lesson segments, Lite mode. */
function LessonHeader({ course, ref_, total, lessonsDone, closeTo, onOutline }: HeaderProps) {
  const { t } = useTranslation();
  const position = t('lesson.position', { number: ref_.number, total });
  const segments = (className: string) => (
    <div className={className}>
      <SegmentedProgress
        total={total}
        done={lessonsDone}
        size="sm"
        label={t('continue.progressLabel', { course: course.title })}
        valueText={t('lesson.lessonsDone', { done: lessonsDone, total })}
      />
    </div>
  );
  const mobileSegments = segments('md:hidden');
  const desktopSegments = segments('hidden w-56 shrink-0 md:block');
  return (
    <div className="sticky top-0 z-nav bg-surface-canvas px-3 pt-3 md:px-5 md:pt-5">
      <header className="mx-auto flex min-h-16 max-w-content items-center gap-3 rounded-lg bg-surface px-3 py-2 md:gap-4 md:px-4">
        <Link
          to={closeTo}
          aria-label={t('lesson.close')}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-1.5 border-line-outline text-ink hover:border-ink"
        >
          <X aria-hidden className="h-5 w-5" />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="truncate text-xs font-semibold text-ink-muted md:text-sm">
            <span className="md:hidden">{t('lesson.headerMobile', { course: course.title, position })}</span>
            <span className="hidden md:inline">{t('lesson.headerDesktop', { course: course.title, week: ref_.module.week, module: ref_.module.title })}</span>
          </p>
          <p className="hidden font-bold md:block">{ref_.lesson.type === 'quiz' ? t('lesson.positionQuiz', { position, type: t('course.lessonType.quiz') }) : position}</p>
          {mobileSegments}
        </div>
        {desktopSegments}
        {onOutline && (
          <Button variant="secondary" size="sm" icon={ListChecks} onClick={onOutline} className="xl:hidden" aria-label={t('lesson.outline.title')}>
            <span className="max-md:sr-only">{t('lesson.outline.button')}</span>
          </Button>
        )}
        <LanguageSwitcher variant="pill" className="hidden md:block" />
        <LiteModePill className="hidden md:inline-flex" />
      </header>
    </div>
  );
}

/**
 * Focused lesson view. One primary action at a time in the bottom bar:
 * quiz → "Check answers" → "Mark as complete" → "Next lesson".
 * Not enrolled: lesson 1 opens as a free preview (no progress saved; Enrol is the action).
 */
export default function LessonPage() {
  const { courseId = '', moduleId = '', lessonId = '' } = useParams();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const online = useOnline();
  const { settings } = useSettings();
  const { state, openLesson, completeLesson, addDataSaved, recordQuiz, queueOp } = useLearner();

  const course = getCourse(courseId);
  const lessons = useMemo(() => (course ? allLessons(course) : []), [course]);
  const index = lessons.findIndex((l) => l.module.id === moduleId && l.lesson.id === lessonId);
  const ref = lessons[index];
  const enrolment = course ? state.enrolments[course.id] : undefined;
  const key = ref?.key ?? '';
  // The lesson body: device copy first, refreshed from the server; re-fetched after each sync
  // (a free enrolment made offline unlocks lessons once it reaches the server).
  const load = useLessonPackage(courseId, key, online, state.syncedAt);
  const sourcePackage = load.status === 'ready' ? load.pkg : null;
  const pkg = useMemo(() => sourcePackage ? localizeLessonPackage(sourcePackage, i18n.language) : null, [sourcePackage, i18n.language]);

  // Simulator edits are kept on the device and synced as a simulator session.
  const simKey = `sim:${courseId}:${key}`;
  const [savedSim, setSavedSim] = useState<{ for: string; id: string; code?: string } | null>(null);
  useEffect(() => {
    let live = true;
    idb
      .get<{ key: string; id: string; code: string }>('kv', simKey)
      .then((row) => live && setSavedSim({ for: simKey, id: row?.id ?? newId(), code: row?.code }))
      .catch(() => live && setSavedSim({ for: simKey, id: newId() }));
    return () => {
      live = false;
    };
  }, [simKey]);
  const sim = savedSim?.for === simKey ? savedSim : null;

  // Quiz state belongs to one lesson: moving to another lesson starts fresh automatically.
  type Quiz = { forKey: string; answers: Record<string, number>; checked: boolean; missing: string[] };
  const barRef = usePublishHeight<HTMLDivElement>('--action-bar-h');
  const [quiz, setQuiz] = useState<Quiz>({ forKey: key, answers: {}, checked: false, missing: [] });
  const current: Quiz = quiz.forKey === key ? quiz : { forKey: key, answers: {}, checked: false, missing: [] };
  const { answers, checked, missing } = current;
  const patchQuiz = (patch: Partial<Quiz>) => setQuiz({ ...current, ...patch });
  // The outline sheet belongs to one lesson too: choosing another lesson closes it.
  const [outline, setOutline] = useState({ forKey: '', open: false });
  const outlineOpen = outline.open && outline.forKey === key;
  const setOutlineOpen = (open: boolean) => setOutline({ forKey: key, open });

  // Remember this lesson as "where you left off" (enrolled learners only).
  useEffect(() => {
    if (course && ref && enrolment) openLesson(course.id, ref.key);
    window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, moduleId, lessonId]);

  // Lite mode: a hosted video that is not loaded is data saved (its measured file size).
  // Counted once per lesson per session; lessons without a video file save nothing.
  const hasVideo = ref?.lesson.type === 'video' && Boolean(pkg?.mediaUrl);
  useEffect(() => {
    if (!ref || !hasVideo || !settings.liteMode || !enrolment) return;
    const seen = readJSON<string[]>(SAVED_KEY, [], 'session');
    const id = `${courseId}:${ref.key}`;
    if (seen.includes(id)) return;
    writeJSON(SAVED_KEY, [...seen, id], 'session');
    addDataSaved(ref.lesson.sizeMb);
  }, [ref, hasVideo, settings.liteMode, courseId, addDataSaved, enrolment]);

  if (!course || !ref) return <NotFound />;
  const preview = !enrolment;
  // Only lesson 1 can be previewed; everything else needs enrolment.
  if (preview && index !== 0) return <Navigate to={`/courses/${course.id}`} replace />;

  const completed = enrolment?.completedLessons ?? [];
  const progress = courseProgress(course, completed);
  const isDone = completed.includes(ref.key);
  const prev = lessons[index - 1];
  const next = lessons[index + 1];
  const questions = pkg?.quiz ?? [];
  const unanswered = questions.filter((q) => answers[q.id] === undefined).length;
  const score = questions.filter((q) => answers[q.id] === q.answer).length;
  const weekLeft = ref.module.lessons.filter((l) => !completed.includes(lessonKey(ref.module.id, l.id)) && l.id !== ref.lesson.id).length;
  const free = course.priceNaira === 0;

  const header = (
    <LessonHeader
      course={course}
      ref_={ref}
      total={lessons.length}
      lessonsDone={progress.lessonsDone}
      closeTo={preview ? `/courses/${course.id}` : `/learning/${course.id}`}
      onOutline={preview ? undefined : () => setOutlineOpen(true)}
    />
  );

  // Offline and not on this device: say so calmly and point to what does work.
  if (load.status === 'offline-missing') {
    return (
      <>
        {header}
        <OfflineBanner />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-prose px-4 py-8 focus:outline-none">
          <EmptyState
            framed
            icon={CloudOff}
            headingLevel="h1"
            title={t('lesson.offline.title')}
            body={t('lesson.offline.body')}
            action={
              <ButtonLink to="/downloads" variant="primary">
                {t('offline.action')}
              </ButtonLink>
            }
          />
        </main>
      </>
    );
  }

  if (load.status === 'locked' || load.status === 'error') {
    return (
      <>
        {header}
        <OfflineBanner />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-prose px-4 py-8 focus:outline-none">
          <EmptyState
            framed
            icon={load.status === 'locked' ? ListChecks : CloudOff}
            headingLevel="h1"
            title={load.status === 'locked' ? t('lesson.locked.title') : t('lesson.loadError.title')}
            body={load.status === 'locked' ? t('lesson.locked.body') : t('lesson.loadError.body')}
            action={
              <ButtonLink to={`/learning/${course.id}`} variant="primary">
                {t('lesson.outline.title')}
              </ButtonLink>
            }
          />
        </main>
      </>
    );
  }

  const markComplete = () => {
    const result = completeLesson(course.id, ref.key);
    if (result.courseCompleted) {
      navigate(`/learning/${course.id}/complete`);
      return;
    }
    if (result.moduleCompleted) {
      const after = courseProgress(course, [...completed, ref.key]);
      toast.show({
        tone: 'success',
        message: t('lesson.toast.moduleDone', {
          week: ref.module.week,
          left: t('progress.leftWithTime', { count: after.modulesTotal - after.modulesDone, minutes: after.minutesLeft }),
        }),
      });
    }
  };

  const checkAnswers = () => {
    const missingIds = questions.filter((q) => answers[q.id] === undefined).map((q) => q.id);
    if (missingIds.length) {
      patchQuiz({ missing: missingIds });
      document.getElementById(`question-${missingIds[0]}`)?.focus();
      return;
    }
    patchQuiz({ missing: [], checked: true });
    if (!preview) recordQuiz(course.id, ref.key, questions.filter((q) => answers[q.id] === q.answer).length, questions.length);
  };

  let primary: { label: string; onClick: () => void; icon?: typeof Check; iconEnd?: typeof ArrowRight };
  if (!isDone && ref.lesson.type === 'quiz' && !checked) primary = { label: t('lesson.actions.check'), onClick: checkAnswers, iconEnd: ArrowRight };
  else if (!isDone) primary = { label: t('lesson.actions.complete'), onClick: markComplete, iconEnd: Check };
  else if (next) primary = { label: t('lesson.actions.next'), onClick: () => navigate(lessonPath(course.id, next)), iconEnd: ArrowRight };
  else primary = { label: t('lesson.actions.finish'), onClick: () => navigate(`/learning/${course.id}/complete`), icon: Award };

  // A short preview of what comes next, beside the button ("Next: Week 4 quiz · 8 min").
  const hint = preview
    ? t('lesson.preview.hint')
    : ref.lesson.type === 'quiz' && !checked && !isDone && unanswered > 0
      ? t('lesson.quiz.answerAll', { count: unanswered })
      : !isDone && weekLeft === 0
        ? t('lesson.weekDoneAfter', { week: ref.module.week })
        : next
          ? t('lesson.nextUp', { title: next.lesson.title, minutes: next.lesson.minutes })
          : null;

  const titleBlock = (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-ink-muted">{t('lesson.eyebrow', { week: ref.module.week, module: ref.module.title })}</p>
      <h1 className="text-2xl">{ref.lesson.title}</h1>
      <div className="flex flex-wrap items-center gap-3 text-sm text-ink-secondary">
        <span>
          {ref.lesson.type === 'quiz'
            ? t('lesson.quiz.meta', { count: questions.length, minutes: ref.lesson.minutes })
            : t('lesson.meta', { type: t(`course.lessonType.${ref.lesson.type}`), minutes: ref.lesson.minutes })}
        </span>
        {isDone && <Badge tone="success">{t('lesson.completed')}</Badge>}
      </div>
    </div>
  );
  const download_ = preview ? null : <DownloadButton courseId={course.id} lessonKey={ref.key} />;
  const onRun =
    preview || !sim
      ? undefined
      : (code: string) => {
          void idb.put('kv', { key: simKey, id: sim.id, code }).catch(() => undefined);
          queueOp({ type: 'sim_save', sessionId: sim.id, kind: 'arduino', refKey: `${course.id}:${ref.key}`, state: { code }, status: 'ran' });
        };
  // Arduino lessons with a circuit (or the board tour) open on the 3D workbench.
  const bench =
    ref.lesson.type !== 'quiz' && Boolean(pkg?.sections?.some((s) => s.blocks.some((b) => b.type === 'simulator' || (b.type === 'diagram' && b.diagram === 'uno-board'))));
  const loading = (
    <p role="status" className="rounded-xl bg-surface p-5 text-ink-muted">
      {t('lesson.loading')}
    </p>
  );

  return (
    <>
      {header}
      <OfflineBanner />
      {bench && pkg?.sections ? (
        <div className="mx-auto w-full max-w-[1500px] px-4 pb-40 pt-5 md:px-5">
          <main id="main" tabIndex={-1} className="flex w-full min-w-0 flex-col gap-5 focus:outline-none">
            {preview && (
              <p className="flex items-start gap-3 rounded-lg bg-accent-soft/60 p-4 text-sm text-ink-secondary">
                <Eye aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <span>{t('lesson.preview.notice', { course: course.title })}</span>
              </p>
            )}
            <div className="flex flex-wrap items-end justify-between gap-4">
              {titleBlock}
              {download_}
            </div>
            {sim ? (
              <Suspense fallback={loading}>
                <ArduinoWorkbench
                  key={ref.key}
                  title={ref.lesson.title}
                  sections={pkg.sections}
                  caps={pkg.capabilities}
                  savedCode={sim.code}
                  onRun={onRun}
                  strip={preview ? undefined : { course, completed, currentKey: ref.key }}
                />
              </Suspense>
            ) : (
              loading
            )}
            {!preview && (
              <div className="w-full max-w-3xl">
                <LessonNotes key={ref.key} courseId={course.id} lessonKey={ref.key} />
              </div>
            )}
          </main>
        </div>
      ) : (
        <div className="mx-auto grid w-full max-w-content grid-cols-1 gap-6 px-4 pb-40 pt-5 md:px-5 xl:grid-cols-[20rem_minmax(0,1fr)]">
          {/* Wide screens: the whole course beside the lesson, so the learner never loses their place. */}
          {!preview && (
            <aside className="hidden xl:block">
              <div className="sticky top-28">
                <LessonOutline course={course} completed={completed} currentKey={ref.key} />
              </div>
            </aside>
          )}
          <main id="main" tabIndex={-1} className="flex w-full min-w-0 max-w-3xl flex-col gap-5 focus:outline-none xl:col-start-2">
            {preview && (
              <p className="flex items-start gap-3 rounded-lg bg-accent-soft/60 p-4 text-sm text-ink-secondary">
                <Eye aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <span>{t('lesson.preview.notice', { course: course.title })}</span>
              </p>
            )}
            {!pkg ? (
              <>
                {titleBlock}
                <p role="status" className="rounded-xl bg-surface p-5 text-ink-muted">
                  {t('lesson.loading')}
                </p>
              </>
            ) : ref.lesson.type === 'video' && !pkg.sections ? (
              <>
                <VideoLesson key={ref.key} lesson={ref.lesson} transcript={pkg.transcript ?? []} mediaUrl={pkg.mediaUrl} mediaSource={pkg.mediaSource} liteMode={settings.liteMode} actions={download_}>
                  {titleBlock}
                </VideoLesson>
              </>
            ) : (
              <>
                {titleBlock}
                {download_}
                {pkg.sections && <StructuredLesson key={ref.key} sections={pkg.sections} caps={pkg.capabilities} savedCode={sim?.code} onRun={onRun} />}
                {!pkg.sections && pkg.reading && <ReadingLesson content={pkg.reading} />}
                {ref.lesson.type === 'quiz' && questions.length > 0 && (
                  <QuizLesson
                    questions={questions}
                    answers={answers}
                    checked={checked || isDone}
                    missing={missing}
                    onAnswer={(id, option) => patchQuiz({ answers: { ...answers, [id]: option }, missing: missing.filter((x) => x !== id) })}
                  />
                )}
              </>
            )}
            {pkg && !preview && <LessonNotes key={ref.key} courseId={course.id} lessonKey={ref.key} />}
          </main>
        </div>
      )}

      {/* One next step, always in the same place. */}
      <div ref={barRef} className="fixed inset-x-0 bottom-0 z-nav border-t border-line bg-surface pb-safe">
        <div className="mx-auto grid max-w-content grid-cols-1 gap-6 px-4 md:px-5 xl:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="flex w-full max-w-3xl items-center gap-3 py-3 xl:col-start-2">
            {prev && !preview ? (
              <ButtonLink to={lessonPath(course.id, prev)} variant="tertiary" icon={ArrowLeft} className="-ml-3 px-3" aria-label={t('lesson.actions.previousAria')}>
                <span className="max-md:sr-only">{t('lesson.actions.previous')}</span>
              </ButtonLink>
            ) : (
              <span />
            )}
            <div className="ml-auto flex min-w-0 items-center justify-end gap-3">
              {isDone && !hint && (
                <p aria-live="polite" className="hidden items-center gap-1 text-sm font-semibold text-success-strong sm:inline-flex">
                  <CheckCircle2 aria-hidden className="h-5 w-5" />
                  {t('lesson.doneNote')}
                </p>
              )}
              {hint && <p className="hidden min-w-0 truncate text-sm font-semibold text-ink-muted md:block">{hint}</p>}
              {checked && !isDone && score < questions.length && (
                <Button variant="secondary" icon={RotateCcw} onClick={() => patchQuiz({ answers: {}, checked: false, missing: [] })}>
                  {t('lesson.quiz.retry')}
                </Button>
              )}
              {preview ? (
                <ButtonLink to={`/enrol/${course.id}`} variant="primary" iconEnd={ArrowRight}>
                  {free ? t('courseDetails.cta.enrolFree') : t('courseDetails.cta.enrol')}
                </ButtonLink>
              ) : (
                <Button variant="primary" icon={primary.icon} iconEnd={primary.iconEnd} onClick={primary.onClick}>
                  {primary.label}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {!preview && (
        <BottomSheet open={outlineOpen} onClose={() => setOutlineOpen(false)} title={course.title}>
          <LessonOutline course={course} completed={completed} currentKey={ref.key} bare />
        </BottomSheet>
      )}
    </>
  );
}
