import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BookOpenText, CheckCircle2, Lightbulb, Play, Video, XCircle } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import type { Lesson } from '../../data/types';
import type { QuizQuestion, ReadingContent } from '../../shared/lessonPackage';
import { useFormat } from '../../i18n/format';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';

/* ───────── Video / audio ───────── */

interface VideoLessonProps {
  lesson: Lesson;
  transcript: string[];
  /** Hosted video, when one has been uploaded. */
  mediaUrl?: string | null;
  mediaSource?: 'gemini-notebook';
  /** Lite mode: don't load the video until the learner asks for it. */
  liteMode: boolean;
  /** Extra actions beside the player (the download button). */
  actions?: ReactNode;
  /** The lesson title block, placed between the player actions and the transcript (reference: Lesson). */
  children?: ReactNode;
}

/**
 * Dark player tile (reference: Lesson). A real <video> when the lesson has a hosted file; in
 * Lite mode it stays unloaded until asked for. Without a file the tile says so plainly and the
 * transcript (the full lesson text) is open below.
 */
export function VideoLesson({ lesson, transcript, mediaUrl, mediaSource, liteMode, actions, children }: VideoLessonProps) {
  const { t } = useTranslation();
  const f = useFormat();
  const [load, setLoad] = useState(false);
  const minutesLabel = t('duration.minutes', { count: lesson.minutes });
  const showVideo = Boolean(mediaUrl) && (!liteMode || load);

  return (
    <div className="flex flex-col gap-3">
      {showVideo ? (
        <video controls preload="metadata" src={mediaUrl!} className="aspect-video w-full rounded-xl bg-ink">
          <track kind="captions" />
        </video>
      ) : (
        <div className="flex flex-col justify-between gap-4 rounded-xl bg-ink p-4 text-ink-inverse md:p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-sidebar-text">
            {mediaUrl ? <Video aria-hidden className="h-4 w-4 shrink-0" /> : <BookOpenText aria-hidden className="h-4 w-4 shrink-0" />}
            {mediaUrl ? t('lesson.player.liteHeld', { minutes: minutesLabel, size: f.decimal(lesson.sizeMb) }) : t('lesson.player.pending', { minutes: minutesLabel })}
          </p>
          {mediaUrl && (
            <Button variant="secondary" size="sm" icon={Play} onClick={() => setLoad(true)} className="self-start">
              {t('lesson.player.loadVideo', { size: f.decimal(lesson.sizeMb) })}
            </Button>
          )}
        </div>
      )}

      {mediaUrl && mediaSource === 'gemini-notebook' && <p className="text-xs text-ink-muted">{t('lesson.generatedVideo')}</p>}

      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}

      {children && <div className="pt-2">{children}</div>}

      <details open={!showVideo} className="group rounded-xl bg-surface">
        <summary className="flex min-h-12 cursor-pointer list-none items-center px-5 font-bold marker:hidden">{t('lesson.videoNotes')}</summary>
        <div className="flex flex-col gap-3 border-t border-line px-5 py-4 text-ink-secondary">
          {transcript.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </details>
    </div>
  );
}

/* ───────── Reading ───────── */

export function ReadingLesson({ content }: { content: ReadingContent }) {
  return (
    <article className="flex flex-col gap-5 rounded-xl bg-surface p-5 text-lg leading-8 text-ink-secondary md:p-8">
      <p>{content.intro}</p>
      {content.sections.map((s) => (
        <section key={s.heading} className="flex flex-col gap-2">
          <h2 className="text-xl font-bold text-ink">{s.heading}</h2>
          <p>{s.body}</p>
        </section>
      ))}
      <p className="flex items-start gap-3 rounded-lg bg-accent-soft p-4 text-base text-ink">
        <Lightbulb aria-hidden className="mt-1 h-5 w-5 shrink-0 text-accent-strong" />
        <span>{content.tip}</span>
      </p>
    </article>
  );
}

/* ───────── Quiz ───────── */

interface QuizLessonProps {
  questions: QuizQuestion[];
  answers: Record<string, number>;
  onAnswer: (id: string, option: number) => void;
  checked: boolean;
  /** Ids of unanswered questions after a premature "Check answers". */
  missing: string[];
}

/**
 * Questions as white tiles (references: Quiz, QuizResult). After checking: the score in
 * celebration yellow, the right answer in green with words, the learner's wrong pick in red
 * with words, and a short explanation under every question.
 */
export function QuizLesson({ questions, answers, onAnswer, checked, missing }: QuizLessonProps) {
  const { t } = useTranslation();
  const score = questions.filter((q) => answers[q.id] === q.answer).length;
  const perfect = score === questions.length;
  const firstRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (checked) firstRef.current?.focus();
  }, [checked]);

  return (
    <div className="flex flex-col gap-4">
      {checked && (
        <div ref={firstRef} tabIndex={-1} role="status" className="flex flex-wrap items-center gap-4 rounded-xl bg-celebrate p-5 text-celebrate-ink focus:outline-none">
          <p aria-hidden className="font-display text-4xl font-extrabold text-ink">
            {t('progress.fraction', { done: score, total: questions.length })}
          </p>
          <p className="min-w-0 flex-1 basis-56">
            <span className="block font-bold text-ink">{t('lesson.quiz.score', { score, total: questions.length })}</span>
            <span>{perfect ? t('lesson.quiz.perfect') : t('lesson.quiz.keepGoing')}</span>
          </p>
        </div>
      )}

      {missing.length > 0 && !checked && (
        <p role="alert" className="flex items-center gap-2 font-semibold text-danger">
          <XCircle aria-hidden className="h-5 w-5" />
          {t('lesson.quiz.answerAll', { count: missing.length })}
        </p>
      )}

      {questions.map((q, qi) => {
        const chosen = answers[q.id];
        const correct = chosen === q.answer;
        return (
          <fieldset
            key={q.id}
            id={`question-${q.id}`}
            tabIndex={-1}
            className={cn('flex flex-col gap-3 rounded-xl bg-surface p-5 focus:outline-none md:p-6', missing.includes(q.id) && 'ring-2 ring-danger')}
          >
            <legend className="mb-1">
              <span className="block text-sm font-bold text-ink-muted">{t('lesson.quiz.questionLabel', { number: qi + 1, total: questions.length })}</span>
              <span className="mt-1 block text-lg font-bold text-ink">{q.question}</span>
            </legend>
            <div className="flex flex-col gap-2">
              {q.options.map((opt, oi) => {
                const isChosen = chosen === oi;
                const showRight = checked && oi === q.answer;
                const showWrong = checked && isChosen && !correct;
                return (
                  <label
                    key={opt}
                    className={cn(
                      'flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-1.5 px-4 py-3',
                      'has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                      showRight
                        ? 'border-success bg-success-soft'
                        : showWrong
                          ? 'border-danger bg-danger-soft'
                          : isChosen
                            ? 'border-accent bg-accent-soft/60'
                            : 'border-line-outline hover:border-ink',
                      checked && 'cursor-default hover:border-line-outline',
                    )}
                  >
                    <input
                      type="radio"
                      name={q.id}
                      checked={isChosen}
                      disabled={checked}
                      onChange={() => onAnswer(q.id, oi)}
                      className={cn('h-5 w-5 shrink-0 accent-accent', (showRight || showWrong) && 'sr-only')}
                    />
                    {showRight && <CheckCircle2 aria-hidden className="h-5 w-5 shrink-0 text-success" filled />}
                    {showWrong && <XCircle aria-hidden className="h-5 w-5 shrink-0 text-danger" />}
                    <span className="min-w-0 flex-1">{opt}</span>
                    {showRight && <span className="shrink-0 text-sm font-bold text-success-strong">{t('lesson.quiz.correctAnswer')}</span>}
                    {showWrong && <span className="shrink-0 text-sm font-bold text-danger-strong">{t('lesson.quiz.yourAnswer')}</span>}
                  </label>
                );
              })}
            </div>
            {checked && <p className="text-sm text-ink-secondary">{q.explanation}</p>}
          </fieldset>
        );
      })}
    </div>
  );
}
