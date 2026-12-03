import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Chalkboard, Check, CloudCheck, Download, Eraser, Lightbulb, PencilSimple, Plus, Sparkles, Trash2, XCircle } from '../../components/ui/icons';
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
import { readBoard, type ReadRow, type Stroke } from './ink';
import { downloadPack, packInstalled, packSize, readRow, removePack, type RowRead } from './mfr/client';

const ROWS = 8;
const ROW_H = 72;
/** Below this, the handwriting model was unsure of some symbol in the row. */
const MODEL_SURE = 0.5;

type Pack = { state: 'checking' | 'missing' | 'downloading' | 'ready' | 'error'; size?: number | null; done?: number; total?: number };
const mb = (bytes: number) => Math.max(1, Math.round(bytes / 1e6));
const rowOfStroke = (st: Stroke) => {
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of st) {
    lo = Math.min(lo, p.y);
    hi = Math.max(hi, p.y);
  }
  return Math.min(ROWS - 1, Math.max(0, Math.floor((lo + hi) / 2 / ROW_H)));
};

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
  const drawing = useRef<Stroke | null>(null);
  /** Every pen stroke on the board, so the board can be read and redrawn. */
  const strokes = useRef<Stroke[]>([]);
  const [reading, setReading] = useState<ReadRow[]>([]);
  const aiReady = online && config.ai;

  /* Handwriting pack: the on-device model that reads algebra and calculus as LaTeX. */
  const [pack, setPack] = useState<Pack>({ state: 'checking' });
  const [modelRows, setModelRows] = useState<(RowRead | null)[]>([]);
  const modelRef = useRef<(RowRead | null)[]>([]);
  const dirty = useRef<Set<number>>(new Set());
  const timer = useRef<number | undefined>(undefined);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const packReady = pack.state === 'ready';

  useEffect(() => {
    let live = true;
    void packInstalled().then(async (ok) => {
      if (!live) return;
      if (ok) return setPack({ state: 'ready' });
      setPack({ state: 'missing' });
      const size = await packSize();
      if (live) setPack((p) => (p.state === 'missing' ? { ...p, size } : p));
    });
    return () => {
      live = false;
    };
  }, [online]);

  const setModel = (next: (RowRead | null)[]) => {
    modelRef.current = next;
    setModelRows(next);
  };
  /** Read every changed row with the model, one at a time (newest board state wins). */
  const runModel = () => {
    window.clearTimeout(timer.current);
    queue.current = queue.current.then(async () => {
      const rows = [...dirty.current];
      dirty.current.clear();
      for (const row of rows) {
        const ink = strokes.current.filter((st) => rowOfStroke(st) === row);
        const next = [...modelRef.current];
        try {
          next[row] = ink.length ? await readRow(ink) : null;
        } catch {
          setPack({ state: 'error' });
          return;
        }
        setModel(Object.assign([...modelRef.current], { [row]: next[row] }));
      }
    });
    return queue.current;
  };
  const markDirty = (rows: number[]) => {
    if (!packReady) return;
    rows.forEach((r) => dirty.current.add(r));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void runModel(), 300);
  };
  const getPack = async () => {
    setPack({ state: 'downloading', done: 0, total: 1 });
    try {
      await downloadPack((done, total) => setPack({ state: 'downloading', done, total }));
      setPack({ state: 'ready' });
      for (let r = 0; r < ROWS; r++) dirty.current.add(r);
      setTimeout(() => void runModel(), 0);
    } catch {
      setPack({ state: 'error' });
    }
  };
  const dropPack = async () => {
    await removePack();
    setModel([]);
    setPack({ state: 'missing', size: await packSize() });
  };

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

  const check = (working: string[] = lines) => {
    const res = checkWorking(exercise, working);
    setResult(res);
    setHint(null);
    if (!working.some((l) => l.trim())) return;
    const wrong = res.firstError >= 0 ? (res.steps[res.firstError] as Extract<StepStatus, { ok: false }>) : null;
    // Personal Learning Memory: structured evidence, recorded on the device and synced.
    queueOp({
      type: 'evidence',
      skill: exercise.skill,
      value: res.solved ? 1 : res.unfinished ? 0.7 : 0.3,
      weight: 0.3,
      ...(wrong && wrong.kind !== 'syntax'
        ? { observation: { kind: 'misconception' as const, code: wrong.kind, detail: t(`studio.hints.kind.${wrong.kind}`).slice(0, 190) } }
        : {}),
      ...(res.solved ? { observation: { kind: 'strength' as const, code: exercise.id, detail: exercise.prompt } } : {}),
    });
    save(working, res.solved ? 'solved' : 'in_progress');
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
        body: {
          exercise: exercise.prompt,
          lines: lines.filter((l) => l.trim()),
          firstErrorIndex: res.firstError,
          errorKind: step.kind,
          hintLevel: level,
          language: ['en', 'ha', 'yo', 'ig'].includes(i18n.language) ? i18n.language : 'en',
        },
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

  const redraw = () => {
    const c = canvas.current;
    const g = ctx();
    if (!c || !g) return;
    g.clearRect(0, 0, c.clientWidth, c.clientHeight);
    g.strokeStyle = '#F4F2ED';
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const st of strokes.current) {
      g.beginPath();
      st.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      if (st.length === 1) g.lineTo(st[0].x + 0.1, st[0].y);
      g.stroke();
    }
  };
  /** Read the board on the device after every stroke: immediate, offline, no network. */
  const reread = () => setReading(readBoard(strokes.current, ROWS, ROW_H));

  useEffect(() => {
    if (mode !== 'write') return;
    const c = canvas.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.clientWidth * ratio;
    c.height = ROWS * ROW_H * ratio;
    const g = c.getContext('2d')!;
    g.scale(ratio, ratio);
    redraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const point = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  /** The eraser removes whole strokes it touches, so the reading stays in step with the board. */
  const eraseAt = (p: { x: number; y: number }) => {
    const hit = (st: Stroke) => st.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 14);
    const gone = strokes.current.filter(hit);
    if (!gone.length) return;
    strokes.current = strokes.current.filter((st) => !hit(st));
    redraw();
    reread();
    markDirty(gone.map(rowOfStroke));
  };
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    if (tool === 'eraser') {
      drawing.current = [p];
      eraseAt(p);
      return;
    }
    drawing.current = [p];
    strokes.current.push(drawing.current);
    setResult(null);
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const g = ctx();
    const st = drawing.current;
    if (!st || !g) return;
    const p = point(e);
    if (tool === 'eraser') return eraseAt(p);
    const last = st[st.length - 1];
    st.push(p);
    g.strokeStyle = '#F4F2ED';
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(last.x, last.y);
    g.lineTo(p.x, p.y);
    g.stroke();
  };
  const up = () => {
    const st = drawing.current;
    drawing.current = null;
    if (st && tool === 'pen') {
      reread();
      markDirty([rowOfStroke(st)]);
    }
  };
  const clearBoard = () => {
    strokes.current = [];
    redraw();
    setReading([]);
    dirty.current.clear();
    setModel([]);
    setResult(null);
  };

  /** One picture of the board for the AI: only on Submit, and only when the device reading is unsure. */
  const readWithAi = async (): Promise<string[] | null> => {
    const c = canvas.current;
    if (!c) return null;
    // Flatten onto the board colour as a small JPEG (a few tens of KB on 3G).
    const out = document.createElement('canvas');
    out.width = Math.min(900, c.clientWidth);
    out.height = Math.round((out.width / c.clientWidth) * ROWS * ROW_H);
    const g = out.getContext('2d')!;
    g.fillStyle = '#1F2A24';
    g.fillRect(0, 0, out.width, out.height);
    g.drawImage(c, 0, 0, out.width, out.height);
    const image = out.toDataURL('image/jpeg', 0.7);
    const r = await api<{ lines: Array<{ row: number; expr: string }> }>('/ai/studio/recognise', { method: 'POST', body: { image }, timeoutMs: 45_000 });
    const next = Array(ROWS).fill('') as string[];
    for (const l of r.lines) if (l.row >= 1 && l.row <= ROWS) next[l.row - 1] = l.expr;
    return next;
  };

  /** Submit: check what the device read; ask the AI to read the picture only if that reading is unsure. */
  const submit = async () => {
    setNotice(null);
    const rows = readBoard(strokes.current, ROWS, ROW_H);
    setReading(rows);
    let working = rows.map((r) => r.text);
    let unsureRow = rows.some((r) => r.unsure);
    if (packReady) {
      setBusy('read');
      await runModel();
      setBusy(null);
      const model = modelRef.current;
      working = rows.map((r, i) => model[i]?.text ?? r.text);
      unsureRow = rows.some((r, i) => r.text && (model[i]?.confidence ?? 0) < MODEL_SURE);
    }
    const unsure = unsureRow || checkWorking(exercise, working).steps.some((st) => !st.ok && st.kind === 'syntax');
    if (unsure && aiReady) {
      setBusy('read');
      try {
        const ai = await readWithAi();
        if (ai && ai.some((l) => l.trim())) {
          working = ai;
          setNotice(t('studio.readDone'));
        }
      } catch {
        setNotice(t('studio.readFailedLocal'));
      } finally {
        setBusy(null);
      }
    } else if (unsure) setNotice(t('studio.readUnsureOffline'));
    setLines([...working, ...Array(ROWS).fill('')].slice(0, Math.max(ROWS, working.length)));
    check(working);
    setMode('type');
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
            {pack.state === 'ready' ? (
              <div className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                <CloudCheck aria-hidden className="h-4 w-4 text-success" />
                <span>{t('studio.pack.ready')}</span>
                <Button size="sm" variant="tertiary" onClick={() => void dropPack()}>
                  {t('studio.pack.remove')}
                </Button>
              </div>
            ) : pack.state === 'downloading' ? (
              <div className="flex flex-col gap-1.5 rounded-lg bg-surface-sunken p-3" role="status">
                <p className="text-sm font-semibold">{t('studio.pack.downloading', { done: mb(pack.done ?? 0), total: mb(pack.total ?? 1) })}</p>
                <div className="h-2 overflow-hidden rounded-full bg-line-outline/40">
                  <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.round(((pack.done ?? 0) / (pack.total ?? 1)) * 100)}%` }} />
                </div>
              </div>
            ) : (pack.state === 'missing' || pack.state === 'error') && online && pack.size !== null ? (
              <div className="flex flex-wrap items-center gap-3 rounded-lg bg-surface-sunken p-3">
                <p className="flex-1 text-sm">{pack.state === 'error' ? t('studio.pack.failed') : t('studio.pack.offer')}</p>
                <Button size="sm" icon={Download} onClick={() => void getPack()}>
                  {pack.size ? t('studio.pack.download', { size: mb(pack.size) }) : t('studio.pack.downloadPlain')}
                </Button>
              </div>
            ) : null}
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
              <Button variant="primary" icon={Check} loading={busy === 'read'} disabled={!reading.some((r) => r.text)} onClick={() => void submit()}>
                {t('studio.submit')}
              </Button>
              <p className="text-sm text-ink-muted">{aiReady ? t('studio.submitNote') : t('studio.submitNoteOffline')}</p>
            </div>
            <div aria-live="polite" className="flex flex-col gap-1 rounded-lg bg-surface-sunken p-3">
              <p className="text-xs font-bold text-ink-muted">{t('studio.liveReading')}</p>
              {reading.some((r) => r.text) ? (
                <ol className="flex flex-col gap-0.5 font-mono text-base">
                  {reading.map((r, i) =>
                    r.text ? (
                      <li key={i} className="flex gap-3">
                        <span className="w-5 text-right text-ink-muted">{i + 1}</span>
                        {packReady && modelRows[i] ? (
                          <span className={cn((modelRows[i]?.confidence ?? 0) < MODEL_SURE && 'rounded bg-warning-soft text-warning-strong')}>{modelRows[i]?.text}</span>
                        ) : (
                          <span className={cn(packReady && 'text-ink-muted')}>
                            {r.symbols.map((sym, k) => (
                              <span key={k} className={cn(sym.confidence < 0.45 && 'rounded bg-warning-soft text-warning-strong')}>
                                {sym.char}
                              </span>
                            ))}
                          </span>
                        )}
                      </li>
                    ) : null,
                  )}
                </ol>
              ) : (
                <p className="text-sm text-ink-muted">{t('studio.liveEmpty')}</p>
              )}
            </div>
          </div>
        )}

        {notice && <Banner tone="info" title={notice} onDismiss={() => setNotice(null)} />}

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon={Check} onClick={() => check()} disabled={mode === 'write'}>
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
