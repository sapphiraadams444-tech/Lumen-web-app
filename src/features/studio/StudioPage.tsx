import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Chalkboard, Check, Eraser, Lightbulb, PencilSimple, Plus, Sparkles, Trash2, XCircle } from '../../components/ui/icons';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { Banner } from '../../components/ui/Banner';
import { Tabs } from '../../components/ui/Tabs';
import { PageHeader } from '../../components/layout/PageHeader';
import { useLearner, newId } from '../../state/learner';
import { useOnline } from '../../state/network';
import { useServerConfig } from '../../lib/config';
import { api } from '../../lib/api';
import { idb } from '../../offline/idb';
import { cn } from '../../lib/cn';
import { checkWorking, EXERCISES, type CheckResult, type Exercise, type StepStatus } from './checker';

const ROWS = 8;
const ROW_H = 56;

type Mode = 'type' | 'write';
type Tool = 'pen' | 'eraser';

interface Saved {
  key: string;
  sessionId: string;
  lines: string[];
}

/** Local, rule-based hints (work offline). Level 1 nudges, 2 names the rule, 3 points at the step. */
function localHint(t: (k: string, o?: Record<string, unknown>) => string, ex: Exercise, res: CheckResult, level: number): string {
  if (res.firstError < 0) return res.unfinished ? t(`studio.hints.unfinished.${ex.kind}`) : t('studio.hints.none');
  const step = res.steps[res.firstError] as Extract<StepStatus, { ok: false }>;
  const n = res.firstError + 1;
  if (level === 1) return t('studio.hints.level1', { n });
  if (level === 2) return t(`studio.hints.kind.${step.kind}`);
  return t('studio.hints.level3', { n, check: ex.kind === 'solve' && res.answer !== undefined ? t('studio.hints.substitute') : t('studio.hints.tryNumber') });
}

export default function StudioPage() {
  const { t, i18n } = useTranslation();
  const tKey = t as unknown as (k: string, o?: Record<string, unknown>) => string;
  const online = useOnline();
  const config = useServerConfig();
  const { queueOp } = useLearner();
  const [exercise, setExercise] = useState<Exercise>(EXERCISES[0]);
  const [mode, setMode] = useState<Mode>('type');
  const [tool, setTool] = useState<Tool>('pen');
  const [lines, setLines] = useState<string[]>(() => Array(ROWS).fill(''));
  const [result, setResult] = useState<CheckResult | null>(null);
  const [hint, setHint] = useState<{ text: string; level: number; ai?: boolean } | null>(null);
  const [busy, setBusy] = useState<'read' | 'hint' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const session = useRef<string>(newId());
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<{ x: number; y: number } | null>(null);
  const aiReady = online && config.ai;

  // Load saved working for this exercise (kept on the device; synced as a studio session).
  useEffect(() => {
    let live = true;
    idb
      .get<Saved>('kv', `studio:${exercise.id}`)
      .then((saved) => {
        if (!live) return;
        session.current = saved?.sessionId ?? newId();
        setLines(saved ? [...saved.lines, ...Array(ROWS).fill('')].slice(0, Math.max(ROWS, saved.lines.length)) : Array(ROWS).fill(''));
        setResult(null);
        setHint(null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [exercise.id]);

  const save = (next: string[], status: string) => {
    const filled = next.filter((l) => l.trim());
    void idb.put('kv', { key: `studio:${exercise.id}`, sessionId: session.current, lines: filled }).catch(() => undefined);
    queueOp({ type: 'sim_save', sessionId: session.current, kind: 'studio', refKey: exercise.id, state: { lines: filled }, status });
  };

  const check = () => {
    const res = checkWorking(exercise, lines);
    setResult(res);
    setHint(null);
    if (!lines.some((l) => l.trim())) return;
    const wrong = res.firstError >= 0 ? (res.steps[res.firstError] as Extract<StepStatus, { ok: false }>) : null;
    // Personal Learning Memory: structured evidence, recorded on the device and synced.
    queueOp({
      type: 'evidence',
      skill: exercise.skill,
      value: res.solved ? 1 : res.unfinished ? 0.7 : 0.3,
      weight: 0.3,
      ...(wrong && wrong.kind !== 'syntax' ? { observation: { kind: 'misconception' as const, code: wrong.kind, detail: t(`studio.hints.kind.${wrong.kind}`).slice(0, 190) } } : {}),
      ...(res.solved ? { observation: { kind: 'strength' as const, code: exercise.id, detail: exercise.prompt } } : {}),
    });
    save(lines, res.solved ? 'solved' : 'in_progress');
    if (res.firstError >= 0 && mode === 'write') drawCircle(res.firstError);
  };

  const nextHint = async (ai: boolean) => {
    const res = result ?? checkWorking(exercise, lines);
    setResult(res);
    const level = Math.min(3, (hint?.level ?? 0) + 1);
    if (!ai) return setHint({ text: localHint(tKey, exercise, res, level), level });
    if (res.firstError < 0) return setHint({ text: localHint(tKey, exercise, res, level), level });
    setBusy('hint');
    try {
      const step = res.steps[res.firstError] as Extract<StepStatus, { ok: false }>;
      const r = await api<{ hint: string }>('/ai/studio/hint', {
        method: 'POST',
        timeoutMs: 25_000,
        body: { exercise: exercise.prompt, lines: lines.filter((l) => l.trim()), firstErrorIndex: res.firstError, errorKind: step.kind, hintLevel: level, language: ['en', 'ha', 'yo', 'ig'].includes(i18n.language) ? i18n.language : 'en' },
      });
      setHint({ text: r.hint, level, ai: true });
    } catch {
      setHint({ text: localHint(tKey, exercise, res, level), level });
      setNotice(t('studio.aiFallback'));
    } finally {
      setBusy(null);
    }
  };

  /* ── Chalkboard ── */
  const ctx = () => canvas.current?.getContext('2d') ?? null;

  useEffect(() => {
    if (mode !== 'write') return;
    const c = canvas.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.clientWidth * ratio;
    c.height = ROWS * ROW_H * ratio;
    const g = c.getContext('2d')!;
    g.scale(ratio, ratio);
  }, [mode]);

  const point = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = point(e);
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const g = ctx();
    if (!drawing.current || !g) return;
    const p = point(e);
    g.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    g.strokeStyle = '#F4F2ED';
    g.lineWidth = tool === 'eraser' ? 22 : 2.5 + (e.pressure || 0.5) * 1.5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(drawing.current.x, drawing.current.y);
    g.lineTo(p.x, p.y);
    g.stroke();
    drawing.current = p;
  };
  const up = () => {
    drawing.current = null;
  };
  const clearBoard = () => {
    const c = canvas.current;
    const g = ctx();
    if (c && g) g.clearRect(0, 0, c.width, c.height);
  };
  function drawCircle(row: number) {
    const c = canvas.current;
    const g = ctx();
    if (!c || !g) return;
    g.save();
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = '#E5484D';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(c.clientWidth / 2, row * ROW_H + ROW_H / 2, c.clientWidth / 2 - 10, ROW_H / 2 - 4, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  /** The only AI call for handwriting: one image, when the learner asks. Never per stroke. */
  const readHandwriting = async () => {
    const c = canvas.current;
    if (!c) return;
    setBusy('read');
    setNotice(null);
    try {
      // Flatten onto the board colour as a small JPEG (a few tens of KB on 3G).
      const out = document.createElement('canvas');
      out.width = Math.min(900, c.clientWidth);
      out.height = Math.round((out.width / c.clientWidth) * ROWS * ROW_H);
      const g = out.getContext('2d')!;
      g.fillStyle = '#1F2A24';
      g.fillRect(0, 0, out.width, out.height);
      g.drawImage(c, 0, 0, out.width, out.height);
      const image = out.toDataURL('image/jpeg', 0.7);
      const r = await api<{ lines: Array<{ row: number; expr: string }> }>('/ai/studio/recognise', { method: 'POST', body: { image }, timeoutMs: 30_000 });
      const next = Array(ROWS).fill('') as string[];
      for (const l of r.lines) if (l.row >= 1 && l.row <= ROWS) next[l.row - 1] = l.expr;
      setLines(next);
      setMode('type');
      setNotice(t('studio.readDone'));
    } catch {
      setNotice(t('studio.readFailed'));
    } finally {
      setBusy(null);
    }
  };

  const status = (i: number) => (result && i < result.steps.length ? result.steps[i] : null);
  // Map filled rows to result indexes (empty rows are skipped by the checker).
  const filledIndex = (() => {
    const map = new Map<number, number>();
    let k = 0;
    lines.forEach((l, i) => l.trim() && map.set(i, k++));
    return map;
  })();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('studio.title')} subtitle={t('studio.subtitle')} />

      <section aria-labelledby="ex-title" className="flex flex-col gap-3">
        <h2 id="ex-title" className="text-sm font-bold text-ink-muted">
          {t('studio.pick')}
        </h2>
        <div className="flex flex-wrap gap-2">
          {EXERCISES.map((ex) => (
            <Chip key={ex.id} selected={ex.id === exercise.id} onClick={() => setExercise(ex)}>
              {ex.prompt}
            </Chip>
          ))}
        </div>
      </section>

      <div className="flex flex-col gap-4 rounded-xl bg-surface p-5 md:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="font-display text-2xl font-extrabold">{t(`studio.task.${exercise.kind}`, { expr: exercise.prompt })}</p>
          <p className="text-sm text-ink-muted">{t('studio.offlineNote')}</p>
        </div>

        <Tabs
          idBase="studio"
          label={t('studio.modeLabel')}
          tabs={[
            { id: 'type', label: t('studio.modes.type') },
            { id: 'write', label: t('studio.modes.write') },
          ]}
          value={mode}
          onChange={(m) => setMode(m)}
        />

        {mode === 'type' ? (
          <ol className="flex flex-col gap-2" aria-label={t('studio.rows')}>
            {lines.map((line, i) => {
              const idx = filledIndex.get(i);
              const st = idx !== undefined ? status(idx) : null;
              const isFirstError = result !== null && idx !== undefined && idx === result.firstError;
              return (
                <li key={i} className="flex items-center gap-3">
                  <span aria-hidden className="w-6 text-right text-sm font-bold text-ink-muted">
                    {i + 1}
                  </span>
                  <input
                    value={line}
                    onChange={(e) => {
                      const next = [...lines];
                      next[i] = e.target.value;
                      setLines(next);
                      setResult(null);
                    }}
                    aria-label={t('studio.rowLabel', { n: i + 1 })}
                    aria-invalid={isFirstError || undefined}
                    inputMode="text"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    className={cn(
                      'min-h-12 flex-1 rounded-lg border-1.5 bg-surface px-3 font-mono text-lg',
                      isFirstError ? 'border-danger ring-4 ring-danger/30' : st?.ok ? 'border-success' : 'border-line-outline',
                    )}
                  />
                  <span className="w-6">
                    {st?.ok && <Check aria-label={t('studio.stepOk')} className="h-5 w-5 text-success" />}
                    {st && !st.ok && <XCircle aria-label={t('studio.stepWrong')} className="h-5 w-5 text-danger" />}
                  </span>
                </li>
              );
            })}
            <li>
              <Button size="sm" variant="tertiary" icon={Plus} onClick={() => setLines([...lines, ''])}>
                {t('studio.addRow')}
              </Button>
            </li>
          </ol>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('studio.tools')}>
              <Button size="sm" variant={tool === 'pen' ? 'primary' : 'secondary'} icon={PencilSimple} aria-pressed={tool === 'pen'} onClick={() => setTool('pen')}>
                {t('studio.pen')}
              </Button>
              <Button size="sm" variant={tool === 'eraser' ? 'primary' : 'secondary'} icon={Eraser} aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')}>
                {t('studio.eraser')}
              </Button>
              <Button size="sm" variant="tertiary" icon={Trash2} onClick={clearBoard}>
                {t('studio.clear')}
              </Button>
            </div>
            <div className="relative overflow-hidden rounded-lg" style={{ background: '#1F2A24' }}>
              {/* Ruled rows: one step per row. */}
              <div aria-hidden className="pointer-events-none absolute inset-0">
                {Array.from({ length: ROWS }, (_, i) => (
                  <div key={i} className="flex items-start border-b border-white/15 pl-2 pt-1 text-xs text-white/40" style={{ height: ROW_H }}>
                    {i + 1}
                  </div>
                ))}
              </div>
              <canvas
                ref={canvas}
                aria-label={t('studio.boardLabel')}
                className="relative block w-full touch-none"
                style={{ height: ROWS * ROW_H, cursor: 'crosshair' }}
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button icon={Sparkles} loading={busy === 'read'} disabled={!aiReady} onClick={() => void readHandwriting()}>
                {t('studio.read')}
              </Button>
              <p className="text-sm text-ink-muted">{aiReady ? t('studio.readNote') : online ? t('studio.aiOff') : t('studio.readOffline')}</p>
            </div>
          </div>
        )}

        {notice && <Banner tone="info" title={notice} onDismiss={() => setNotice(null)} />}

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon={Check} onClick={check} disabled={mode === 'write'}>
            {t('studio.check')}
          </Button>
          <Button icon={Lightbulb} onClick={() => void nextHint(false)}>
            {t('studio.hint')}
          </Button>
          {aiReady && (
            <Button variant="tertiary" icon={Sparkles} loading={busy === 'hint'} onClick={() => void nextHint(true)}>
              {t('studio.aiHint')}
            </Button>
          )}
        </div>
        {mode === 'write' && <p className="text-sm text-ink-muted">{t('studio.writeThenRead')}</p>}

        {result && (
          <div role="status">
            {result.solved ? (
              <Banner tone="success" title={t('studio.result.solved')}>
                {exercise.kind === 'solve' && result.answer !== undefined ? t('studio.result.answer', { answer: Number(result.answer.toFixed(4)) }) : null}
              </Banner>
            ) : result.firstError >= 0 ? (
              <Banner tone="warning" title={t('studio.result.firstError', { n: [...filledIndex.entries()].find(([, k]) => k === result.firstError)![0] + 1 })}>
                {t(`studio.hints.kind.${(result.steps[result.firstError] as Extract<StepStatus, { ok: false }>).kind}`)}
              </Banner>
            ) : result.unfinished ? (
              <Banner tone="info" title={t('studio.result.unfinished')} />
            ) : (
              <Banner tone="info" title={t('studio.result.empty')} />
            )}
          </div>
        )}
        {hint && (
          <p className="flex items-start gap-3 rounded-lg bg-accent-soft p-4 text-ink">
            <Lightbulb aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent-strong" />
            <span>
              <span className="block text-xs font-bold text-ink-muted">{hint.ai ? t('studio.hintAi', { level: hint.level }) : t('studio.hintLocal', { level: hint.level })}</span>
              {hint.text}
            </span>
          </p>
        )}
      </div>
      <p className="flex items-center gap-2 text-sm text-ink-muted">
        <Chalkboard aria-hidden className="h-4 w-4" />
        {t('studio.privacy')}
      </p>
    </div>
  );
}
