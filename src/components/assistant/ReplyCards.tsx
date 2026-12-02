import { Link, useNavigate } from 'react-router';
import { CheckCircle2, Headset, PlayCircle } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import type { AssistantCard } from '../../assistant/types';
import { getCourse } from '../../data/courses';
import type { Course } from '../../data/types';
import { splitInstalments, useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import { useAssistant } from '../../state/assistant';
import { allLessons, courseProgress } from '../../lib/progress';
import { inProgressCourses, lessonPath } from '../../lib/recommend';
import { Button, ButtonLink } from '../ui/Button';
import { ProgressRing } from '../ui/ProgressRing';
import { CourseThumbnail } from '../course/CourseThumbnail';
import { PriceTag } from '../course/PriceTag';
import { lessonTypeIcon } from '../course/ContinueCard';
import { useNow } from '../../hooks/useNow';

const cardBox = 'flex flex-col gap-3 rounded-lg border-1.5 border-line-outline bg-surface p-3';

/** View + one-tap Enrol. Free: confirm right here in the chat. Paid: straight to payment (step 2). */
function CourseActions({ course }: { course: Course }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { state } = useLearner();
  const { setOpen, push } = useAssistant();
  const enrolment = state.enrolments[course.id];
  const close = () => setOpen(false);
  const enrolVariant = 'primary';

  let enrol;
  if (enrolment) {
    const p = courseProgress(course, enrolment.completedLessons);
    enrol = p.next ? (
      <ButtonLink to={lessonPath(course.id, p.next)} size="sm" variant={enrolVariant} onClick={close}>
        {t('assistant.actions.continue')}
      </ButtonLink>
    ) : null;
  } else if (course.priceNaira === 0) {
    enrol = (
      <Button size="sm" variant={enrolVariant} onClick={() => push({ i18n: { key: 'assistant.replies.enrolConfirm', params: { course: course.title } }, cards: [{ type: 'enrolConfirm', courseId: course.id }] })}>
        {t('assistant.actions.enrol')}
      </Button>
    );
  } else {
    enrol = (
      <Button
        size="sm"
        variant={enrolVariant}
        onClick={() => {
          close();
          navigate(`/enrol/${course.id}/pay`);
        }}
      >
        {t('assistant.actions.enrol')}
      </Button>
    );
  }
  return (
    <>
      <ButtonLink to={`/courses/${course.id}`} size="sm" variant="secondary" onClick={close} className="flex-1">
        {t('assistant.actions.view')}
      </ButtonLink>
      {enrol}
    </>
  );
}

/** Course replies as compact cards with View and Enrol (reference: Assistant), then a way to a person. */
function CoursesCard({ ids }: { ids: string[] }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { setOpen } = useAssistant();
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {ids.map((id) => {
          const course = getCourse(id);
          if (!course) return null;
          return (
            <li key={id} className={cardBox}>
              <div className="flex items-center gap-3">
                <CourseThumbnail category={course.category} iconSize="sm" className="h-12 w-12 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold">{course.title}</h4>
                  <p className="text-xs text-ink-muted">
                    {t(course.certificate ? 'assistant.courseMetaCert' : 'assistant.courseMeta', {
                      weeks: t('course.weeks', { count: course.durationWeeks }),
                      rating: f.rating(course.rating),
                    })}
                  </p>
                </div>
                <PriceTag priceNaira={course.priceNaira} className="shrink-0" />
              </div>
              <div className="flex gap-2">
                <CourseActions course={course} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="flex flex-wrap gap-x-1 text-sm text-ink-muted">
        <span>{t('assistant.preferPerson')}</span>
        <Link to="/help#advisor" onClick={() => setOpen(false)} className="font-bold text-accent underline underline-offset-4">
          {t('assistant.handoff.action')}
        </Link>
      </p>
    </div>
  );
}

function FeeCard({ id }: { id: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  const now = useNow();
  const course = getCourse(id);
  if (!course) return null;
  const [first, rest] = splitInstalments(course.priceNaira, 3);
  return (
    <div className={cardBox}>
      <p className="font-bold">{course.title}</p>
      <dl className="flex flex-col divide-y divide-line text-sm">
        <div className="flex justify-between gap-3 py-2">
          <dt className="text-ink-secondary">{t('assistant.fee.full')}</dt>
          <dd>
            <PriceTag priceNaira={course.priceNaira} />
          </dd>
        </div>
        {course.priceNaira > 0 && course.instalmentsAvailable && (
          <div className="flex flex-col gap-1 py-2">
            <dt className="text-ink-secondary">{t('assistant.fee.instalments')}</dt>
            {[first, rest, rest].map((amount, i) => (
              <dd key={i} className="flex justify-between gap-3">
                <span className="text-ink-muted">{i === 0 ? t('enrol.pay.schedule.today') : f.date(now + i * 30 * 86_400_000, 'medium')}</span>
                <span className="font-semibold">{f.naira(amount)}</span>
              </dd>
            ))}
          </div>
        )}
        <div className="flex justify-between gap-3 py-2">
          <dt className="text-ink-secondary">{t('assistant.fee.certificate')}</dt>
          <dd className="font-semibold">{course.certificate ? t('assistant.fee.included') : t('assistant.fee.notIncluded')}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <CourseActions course={course} />
      </div>
    </div>
  );
}

function ProgressCard({ ids }: { ids: string[] }) {
  const { t } = useTranslation();
  const { state } = useLearner();
  const { setOpen } = useAssistant();
  const items = inProgressCourses(state).filter((i) => ids.includes(i.course.id));
  const done = ids
    .map((id) => ({ course: getCourse(id), e: state.enrolments[id] }))
    .filter((x) => x.course && x.e && courseProgress(x.course, x.e.completedLessons).complete);
  return (
    <ul className="flex flex-col gap-2">
      {items.map(({ course, progress, resume }) => (
        <li key={course.id} className={cardBox}>
          <div className="flex items-center gap-3">
            <ProgressRing
              value={progress.percent}
              size={56}
              stroke={7}
              label={t('continue.progressLabel', { course: course.title })}
              valueText={t('progress.modulesDone', { done: progress.modulesDone, total: progress.modulesTotal })}
            >
              <span aria-hidden className="text-xs font-bold">
                {t('progress.fraction', { done: progress.modulesDone, total: progress.modulesTotal })}
              </span>
            </ProgressRing>
            <div className="min-w-0">
              <p className="font-bold">{course.title}</p>
              <p className="text-sm text-ink-muted">
                {t('progress.leftWithTime', { count: progress.modulesTotal - progress.modulesDone, minutes: progress.minutesLeft })}
              </p>
            </div>
          </div>
          <ButtonLink to={lessonPath(course.id, resume)} size="sm" variant="primary" icon={PlayCircle} onClick={() => setOpen(false)}>
            {t('assistant.actions.continueLesson', { number: resume.number })}
          </ButtonLink>
        </li>
      ))}
      {done.map(({ course }) => (
        <li key={course!.id} className={cardBox}>
          <p className="flex items-center gap-2 font-bold">
            <CheckCircle2 aria-hidden className="h-5 w-5 text-success" />
            {course!.title}
          </p>
          <ButtonLink to={`/learning/${course!.id}`} size="sm" onClick={() => setOpen(false)}>
            {t('assistant.actions.viewProgress')}
          </ButtonLink>
        </li>
      ))}
    </ul>
  );
}

function NextCard({ courseId, lessonKey }: { courseId: string; lessonKey: string }) {
  const { t } = useTranslation();
  const { setOpen } = useAssistant();
  const course = getCourse(courseId);
  const ref = course && allLessons(course).find((l) => l.key === lessonKey);
  if (!course || !ref) return null;
  const Icon = lessonTypeIcon[ref.lesson.type];
  return (
    <div className={cardBox}>
      <div className="flex items-start gap-3">
        <Icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
        <div className="min-w-0">
          <p className="font-bold">{ref.lesson.title}</p>
          <p className="text-sm text-ink-muted">
            {t('assistant.next.meta', { course: course.title, number: ref.number, minutes: ref.lesson.minutes })}
          </p>
        </div>
      </div>
      <ButtonLink to={lessonPath(course.id, ref)} size="sm" variant="primary" icon={PlayCircle} onClick={() => setOpen(false)}>
        {t('assistant.actions.start')}
      </ButtonLink>
    </div>
  );
}

function EnrolConfirmCard({ id }: { id: string }) {
  const { t } = useTranslation();
  const { state, enrol } = useLearner();
  const { push } = useAssistant();
  const course = getCourse(id);
  if (!course) return null;
  if (state.enrolments[id]) {
    return (
      <p className="flex items-center gap-2 text-sm font-semibold text-success-strong">
        <CheckCircle2 aria-hidden className="h-5 w-5" />
        {t('assistant.enrolledShort')}
      </p>
    );
  }
  return (
    <div className={cardBox}>
      <p className="font-bold">{course.title}</p>
      <p className="text-sm text-ink-secondary">
        {t('assistant.confirm.meta', { weeks: t('course.weeks', { count: course.durationWeeks }), lessons: t('courseDetails.lessons', { count: allLessons(course).length }) })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            enrol(id, 'free');
            push({ i18n: { key: 'assistant.replies.enrolled', params: { course: course.title } }, cards: [{ type: 'enrolled', courseId: id }] });
          }}
        >
          {t('assistant.confirm.yes')}
        </Button>
        <Button size="sm" variant="tertiary" onClick={() => push({ i18n: { key: 'assistant.replies.notNow' }, suggestions: ['findData', 'next'] })}>
          {t('assistant.confirm.no')}
        </Button>
      </div>
    </div>
  );
}

function EnrolledCard({ id }: { id: string }) {
  const { t } = useTranslation();
  const { setOpen } = useAssistant();
  const course = getCourse(id);
  if (!course) return null;
  const first = allLessons(course)[0];
  return (
    <div className={cardBox}>
      <p className="flex items-center gap-2 font-bold text-success-strong">
        <CheckCircle2 aria-hidden className="h-5 w-5" />
        {t('assistant.enrolledShort')}
      </p>
      <ButtonLink to={lessonPath(id, first)} variant="primary" icon={PlayCircle} onClick={() => setOpen(false)}>
        {t('enrol.success.start')}
      </ButtonLink>
    </div>
  );
}

/** The fallback: a real person, with the question passed along (reference: MobileStateAIFallback). */
function HandoffCard() {
  const { t } = useTranslation();
  const { setOpen, messages } = useAssistant();
  const lastQuestion = [...messages].reverse().find((m) => m.role === 'user')?.text;
  return (
    <div className={cardBox}>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Headset aria-hidden className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="font-bold">{t('assistant.handoff.title')}</p>
          <p className="text-sm text-ink-muted">{t('assistant.handoff.body')}</p>
        </div>
      </div>
      <ButtonLink to="/help#advisor" state={{ question: lastQuestion }} variant="primary" size="sm" onClick={() => setOpen(false)}>
        {t('assistant.handoff.action')}
      </ButtonLink>
    </div>
  );
}

export function ReplyCard({ card }: { card: AssistantCard }) {
  switch (card.type) {
    case 'courses':
      return <CoursesCard ids={card.courseIds} />;
    case 'fee':
      return <FeeCard id={card.courseId} />;
    case 'progress':
      return <ProgressCard ids={card.courseIds} />;
    case 'next':
      return <NextCard courseId={card.courseId} lessonKey={card.lessonKey} />;
    case 'enrolConfirm':
      return <EnrolConfirmCard id={card.courseId} />;
    case 'enrolled':
      return <EnrolledCard id={card.courseId} />;
    case 'handoff':
      return <HandoffCard />;
  }
}
