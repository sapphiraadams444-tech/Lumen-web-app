import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Headphones, Lightbulb, Pause, Play, Video, XCircle } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import type { Course, Lesson, Module } from '../../data/types';
import { readingFor, transcriptFor, type QuizQuestion } from '../../data/lessonContent';
import { useFormat } from '../../i18n/format';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';

/* ───────── Video / audio ───────── */

const DEMO_PLAY_MS = 8000; // a "lesson" plays in 8s in the demo

function usePlayback() {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setProgress((p) => {
        const next = Math.min(100, p + (250 / DEMO_PLAY_MS) * 100);
        if (next >= 100) setPlaying(false);
        return next;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [playing]);
  return {
    playing,
    progress,
    toggle: () => {
      if (progress >= 100) setProgress(0);
      setPlaying((p) => !p);
    },
  };
}

/** 0:00 style clock for the demo timeline. */
function clock(totalSeconds: number) {
  const s = Math.round(totalSeconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface VideoLessonProps {
  course: Course;
  lesson: Lesson;
  /** Start in audio + transcript mode (Lite mode, or only audio was downloaded). */
  audioFirst: boolean;
  /** Video can't be chosen (e.g. offline with an audio-only download). */
  audioLocked: boolean;
  /** Extra actions beside the audio toggle (the download button). */
  actions?: ReactNode;
  /** The lesson title block, placed between the player actions and the transcript (reference: Lesson). */
  children?: ReactNode;
}

/** Dark player tile (reference: Lesson): what it is and its size, a big play button and a timeline. */
export function VideoLesson({ course, lesson, audioFirst, audioLocked, actions, children }: VideoLessonProps) {
  const { t } = useTranslation();
  const f = useFormat();
  const [mode, setMode] = useState<'video' | 'audio'>(audioFirst ? 'audio' : 'video');
  const play = usePlayback();
  const audioSize = lesson.audioSizeMb ?? lesson.sizeMb;
  const minutesLabel = t('duration.minutes', { count: lesson.minutes });
  const playLabel = play.playing ? t('lesson.player.pause') : t('lesson.player.play');
  const elapsed = clock((play.progress / 100) * lesson.minutes * 60);
  const total = clock(lesson.minutes * 60);
  const audio = mode === 'audio';
  const label =
    play.progress >= 100
      ? t('lesson.player.finished')
      : audio
        ? t('lesson.player.audioNote', { minutes: minutesLabel, size: f.decimal(audioSize) })
        : t('lesson.player.videoLabel', { minutes: minutesLabel, size: f.decimal(lesson.sizeMb) });

  return (
    <div className="flex flex-col gap-3">
      <div className={cn('flex flex-col justify-between gap-4 rounded-xl bg-ink p-4 text-ink-inverse md:p-5', !audio && 'aspect-video')}>
        <p className="flex items-center gap-2 text-sm font-semibold text-sidebar-text">
          {audio ? <Headphones aria-hidden className="h-4 w-4 shrink-0" /> : <Video aria-hidden className="h-4 w-4 shrink-0" />}
          {label}
        </p>
        <button
          type="button"
          onClick={play.toggle}
          aria-label={playLabel}
          className={cn(
            'flex shrink-0 items-center justify-center self-center rounded-full bg-surface text-ink transition-transform duration-fast focus-visible:outline-accent-muted active:scale-95',
            audio ? 'h-14 w-14' : 'h-16 w-16 md:h-20 md:w-20',
          )}
        >
          {play.playing ? <Pause aria-hidden className="h-8 w-8" filled /> : <Play aria-hidden className="ml-1 h-8 w-8" filled />}
        </button>
        <div className="flex items-center gap-3 text-xs font-semibold text-sidebar-text">
          <span aria-hidden>{elapsed}</span>
          <div
            role="progressbar"
            aria-label={t('lesson.player.progress')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(play.progress)}
            className="h-1 flex-1 overflow-hidden rounded-full bg-sidebar-line"
          >
            <div className="h-full rounded-full bg-surface transition-[width] duration-base" style={{ width: `${play.progress}%` }} />
          </div>
          <span aria-hidden>{total}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!audioLocked && lesson.audioSizeMb !== undefined && (
          <Button variant="secondary" size="sm" icon={audio ? Video : Headphones} onClick={() => setMode((m) => (m === 'video' ? 'audio' : 'video'))}>
            {audio ? t('lesson.player.switchVideo', { size: f.decimal(lesson.sizeMb) }) : t('lesson.player.switchAudio', { size: f.decimal(audioSize) })}
          </Button>
        )}
        {actions}
        {audio && !audioLocked && (
          <p className="basis-full text-sm text-ink-muted">{t('lesson.player.saving', { size: f.decimal(lesson.sizeMb - audioSize) })}</p>
        )}
      </div>

      {children && <div className="pt-2">{children}</div>}

      <details open={audio} className="group rounded-xl bg-surface">
        <summary className="flex min-h-12 cursor-pointer list-none items-center px-5 font-bold marker:hidden">{t('lesson.transcript')}</summary>
        <div className="flex flex-col gap-3 border-t border-line px-5 py-4 text-ink-secondary">
          {transcriptFor(course, lesson).map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      </details>
    </div>
  );
}

/* ───────── Reading ───────── */

export function ReadingLesson({ course, module, lesson }: { course: Course; module: Module; lesson: Lesson }) {
  const content = readingFor(course, module, lesson);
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
