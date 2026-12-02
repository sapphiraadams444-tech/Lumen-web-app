import { useEffect, useMemo, useState } from 'react';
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
import { quizFor } from '../../data/lessonContent';
import { downloadKey } from '../../data/seed';
import { useLearner } from '../../state/learner';
import { useSettings } from '../../state/settings';
import { useOnline } from '../../state/network';
import { readJSON, writeJSON } from '../../state/storage';
import { allLessons, courseProgress, lessonKey, type LessonRef } from '../../lib/progress';
import { lessonPath } from '../../lib/recommend';
import { QuizLesson, ReadingLesson, VideoLesson } from './LessonContent';
import { usePublishHeight } from '../../hooks/usePublishHeight';
import { LessonOutline } from './LessonOutline';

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
          <p className="hidden font-bold md:block">
            {ref_.lesson.type === 'quiz' ? t('lesson.positionQuiz', { position, type: t('course.lessonType.quiz') }) : position}
          </p>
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
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const online = useOnline();
  const { settings } = useSettings();
  const { state, openLesson, completeLesson, addDataSaved, recordPerfectQuiz } = useLearner();

  const course = getCourse(courseId);
  const lessons = useMemo(() => (course ? allLessons(course) : []), [course]);
  const index = lessons.findIndex((l) => l.module.id === moduleId && l.lesson.id === lessonId);
  const ref = lessons[index];
  const enrolment = course ? state.enrolments[course.id] : undefined;
  const key = ref?.key ?? '';
  const download = course ? state.downloads[downloadKey(course.id, key)] : undefined;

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

  const audioFirst = settings.liteMode || (!!download?.audioOnly && !online);

  // Count Lite-mode savings once per lesson per session (feeds the dashboard counter).
  useEffect(() => {
    if (!ref || ref.lesson.type !== 'video' || !settings.liteMode || ref.lesson.audioSizeMb === undefined) return;
    const seen = readJSON<string[]>(SAVED_KEY, [], 'session');
    const id = `${courseId}:${ref.key}`;
    if (seen.includes(id)) return;
    writeJSON(SAVED_KEY, [...seen, id], 'session');
    addDataSaved(ref.lesson.sizeMb - ref.lesson.audioSizeMb);
  }, [ref, settings.liteMode, courseId, addDataSaved]);

  if (!course || !ref) return <NotFound />;
  const preview = !enrolment;
  // Only lesson 1 can be previewed; everything else needs enrolment.
  if (preview && index !== 0) return <Navigate to={`/courses/${course.id}`} replace />;

  const completed = enrolment?.completedLessons ?? [];
  const progress = courseProgress(course, completed);
  const isDone = completed.includes(ref.key);
  const prev = lessons[index - 1];
  const next = lessons[index + 1];
  const questions = ref.lesson.type === 'quiz' ? quizFor(course, ref.module, ref.lesson) : [];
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

  // Offline and not downloaded: say so calmly and point to what does work.
  if (!online && !download) {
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
    if (questions.every((q) => answers[q.id] === q.answer)) recordPerfectQuiz();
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
      <h1 className="text-2xl md:text-3xl">{ref.lesson.title}</h1>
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

  return (
    <>
      {header}
      <OfflineBanner />
      <div className="mx-auto grid w-full max-w-content grid-cols-1 gap-6 px-4 pb-40 pt-5 md:px-5 xl:grid-cols-[18rem_minmax(0,1fr)]">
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
          {ref.lesson.type === 'video' ? (
            <>
              <VideoLesson
                key={ref.key}
                course={course}
                lesson={ref.lesson}
                audioFirst={audioFirst}
                audioLocked={!online && !!download?.audioOnly}
                actions={download_}
              >
                {titleBlock}
              </VideoLesson>
            </>
          ) : (
            <>
              {titleBlock}
              {download_}
              {ref.lesson.type === 'reading' && <ReadingLesson course={course} module={ref.module} lesson={ref.lesson} />}
              {ref.lesson.type === 'quiz' && (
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
        </main>
      </div>

      {/* One next step, always in the same place. */}
      <div ref={barRef} className="fixed inset-x-0 bottom-0 z-nav border-t border-line bg-surface pb-safe">
        <div className="mx-auto grid max-w-content grid-cols-1 gap-6 px-4 md:px-5 xl:grid-cols-[18rem_minmax(0,1fr)]">
          <div className="flex w-full max-w-3xl items-center gap-3 py-3 xl:col-start-2">
            {prev && !preview ? (
              <ButtonLink
                to={lessonPath(course.id, prev)}
                variant="tertiary"
                icon={ArrowLeft}
                className="-ml-3 px-3"
                aria-label={t('lesson.actions.previousAria')}
              >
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
