import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Chalkboard, Check, CloudCheck, Lightbulb, Plus, Sparkles, XCircle } from '../../components/ui/icons';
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
import { useFullscreen } from '../../lib/fullscreen';
import { checkWorking, EXERCISES, type CheckResult, type Exercise, type StepStatus } from './checker';
import { groupLines, readLine, type Line, type ReadRow, type Stroke } from './ink';
import { Board, type BoardHandle } from './Board';
import type { RowRead } from './mfr/client';
import { HandwritingPackGate, type Pack } from './HandwritingPackGate';

// Type mode stays independent of optional model files, workers and their configuration.
const handwriting = () => import('./mfr/client');

const ROWS = 8;
/** Below this, the handwriting model was unsure of some symbol in the line. */
const MODEL_SURE = 0.5;

/** The quick recogniser judges sizes against the line's own height (lines are free-form, not ruled). */
const lineHeight = (l: Line) => Math.max(56, l.box.maxY - l.box.minY);

/** Stable ids for strokes, so a line's model reading is reused until its ink changes. */
const strokeIds = new WeakMap<Stroke, number>();
let nextStrokeId = 0;
const lineKey = (l: Line) =>
  l.strokes
    .map((st) => {
      let id = strokeIds.get(st);
      if (id === undefined) strokeIds.set(st, (id = ++nextStrokeId));
      return id;
    })
    .sort((a, z) => a - z)
    .join(',');

type Mode = 'type' | 'write';

interface Saved {
  key: string;
  sessionId: string;
  lines: string[];
}
interface SavedInk {
  key: string;
  strokes: Stroke[];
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
  const [lines, setLines] = useState<string[]>(() => Array(ROWS).fill(''));
  const [result, setResult] = useState<CheckResult | null>(null);
  const [hint, setHint] = useState<{ text: string; level: number; ai?: boolean } | null>(null);
  const [busy, setBusy] = useState<'read' | 'hint' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [full, setFullscreen] = useFullscreen();
  const session = useRef<string>(newId());
  const board = useRef<BoardHandle>(null);
  /** Every pen stroke on the board, in board coordinates and in the order written. */
  const strokes = useRef<Stroke[]>([]);
  /** The board's lines of working, in writing order, and what the quick recogniser reads in each. */
  const [inkLines, setInkLines] = useState<Line[]>([]);
  const [reading, setReading] = useState<ReadRow[]>([]);
  const aiReady = online && config.ai;

  /* Handwriting pack: the on-device model that reads algebra and calculus as LaTeX. */
  const [pack, setPack] = useState<Pack>({ state: 'checking' });
  const [boardVersion, setBoardVersion] = useState(0);
  const packOperation = useRef(false);
  const generation = useRef(0);
  /** Model readings by line key (the line's strokes); a line is read again only when its ink changes. */
  const modelCache = useRef(new Map<string, RowRead>());
  const [modelReads, setModelReads] = useState<ReadonlyMap<string, RowRead>>(new Map());
  const timer = useRef<number | undefined>(undefined);
  const saveTimer = useRef<number | undefined>(undefined);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const packReady = pack.state === 'ready';

  useEffect(() => {
    if (mode !== 'write' || packOperation.current) return;
    let live = true;
    void (async () => {
      try {
        const client = await handwriting();
        const ok = await client.packInstalled();
        if (!live || packOperation.current) return;
        if (ok) return setPack((p) => p.state === 'ready' ? p : { state: 'cached' });
        setPack({ state: 'missing' });
        const size = await client.packSize();
        if (live && !packOperation.current) setPack((p) => p.state === 'missing' ? { ...p, size } : p);
      } catch { if (live && !packOperation.current) setPack({ state: 'error' }); }
    })();
    return () => {
      live = false;
    };
  }, [online, mode]);

  useEffect(() => () => {
    generation.current++;
    window.clearTimeout(timer.current);
    // Let the last debounced ink save finish; it only writes to IndexedDB.
  }, []);

  const finishPreparing = () => {
    const restoreFocus = Boolean(document.activeElement?.closest('[data-handwriting-gate]'));
    modelCache.current.clear();
    setModelReads(new Map());
    setBoardVersion((v) => v + 1);
    setPack({ state: 'ready' });
    if (restoreFocus) requestAnimationFrame(() => {
      const tab = document.getElementById('studio-tab-write');
      if (tab?.getAttribute('aria-selected') === 'true') tab.focus();
    });
  };

  useEffect(() => {
    if (pack.state !== 'cached' || mode !== 'write' || packOperation.current) return;
    packOperation.current = true;
    const current = ++generation.current;
    setPack({ state: 'initializing' });
    void handwriting().then((client) => client.initialisePack()).then(() => {
      if (current === generation.current) finishPreparing();
    }).catch(() => {
      if (current === generation.current) setPack({ state: 'error' });
    }).finally(() => { packOperation.current = false; });
    // The operation survives a tab switch so Type remains usable during warm-up.
  }, [pack.state, mode]);

  /** Read every line the model has not seen yet, one at a time (the newest board state wins). */
  const runModel = () => {
    window.clearTimeout(timer.current);
    const version = generation.current;
    queue.current = queue.current.then(async () => {
      if (version !== generation.current) return;
      const current = groupLines(strokes.current);
      const keys = new Set(current.map(lineKey));
      for (const k of [...modelCache.current.keys()]) if (!keys.has(k)) modelCache.current.delete(k);
      for (const l of current) {
        const key = lineKey(l);
        if (modelCache.current.has(key)) continue;
        try {
          const client = await handwriting();
          const row = await client.readRow(l.strokes);
          if (version !== generation.current) return;
          modelCache.current.set(key, row);
        } catch {
          if (version === generation.current) {
            setPack({ state: 'error' });
            setFullscreen(false);
          }
          return;
        }
        setModelReads(new Map(modelCache.current));
      }
    });
    return queue.current;
  };

  useEffect(() => {
    if (!packReady || mode !== 'write') return;
    const frame = requestAnimationFrame(() => board.current?.fit());
    void runModel();
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packReady, mode, boardVersion]);
  const getPack = async () => {
    if (packOperation.current) return;
    packOperation.current = true;
    const current = ++generation.current;
    setPack({ state: 'downloading', done: 0, total: pack.size ?? undefined });
    try {
      const client = await handwriting();
      await client.downloadPack((done, total) => { if (current === generation.current) setPack({ state: 'downloading', done, total }); });
      if (current !== generation.current) return;
      setPack({ state: 'initializing' });
      await client.initialisePack();
      if (current === generation.current) finishPreparing();
    } catch {
      if (current === generation.current) setPack({ state: 'error' });
    } finally { packOperation.current = false; }
  };
  const dropPack = async () => {
    if (packOperation.current) return;
    packOperation.current = true;
    const current = ++generation.current;
    setPack({ state: 'checking' });
    setFullscreen(false);
    try {
      const client = await handwriting();
      await client.removePack();
      if (current !== generation.current) return;
      modelCache.current.clear();
      setModelReads(new Map());
      setPack({ state: 'missing' });
      void client.packSize().then((size) => {
        if (current === generation.current && !packOperation.current) setPack({ state: 'missing', size });
      });
    } catch { if (current === generation.current) setPack({ state: 'error' }); }
    finally { packOperation.current = false; }
  };

  /** After any change to the ink: regroup the lines, read them on the device, and keep the ink on the device. */
  const inkChanged = (persist = true) => {
    const ls = groupLines(strokes.current);
    setInkLines(ls);
    setReading(ls.map((l) => readLine(l.strokes, lineHeight(l))));
    setResult(null);
    if (packReady) {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void runModel(), 300);
    }
    if (!persist) return;
    const key = `studio-ink:${exercise.id}`;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void idb.put('kv', { key, strokes: strokes.current } satisfies SavedInk).catch(() => undefined), 500);
  };

  const getInk = () => strokes.current;
  const setInk = (next: Stroke[], done: boolean) => {
    strokes.current = next;
    if (done) inkChanged();
  };

  // Load saved working for this exercise (kept on the device; typed rows also sync as a studio session).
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
    strokes.current = [];
    inkChanged(false);
    idb
      .get<SavedInk>('kv', `studio-ink:${exercise.id}`)
      .then((ink) => {
        if (!live || !ink?.strokes?.length) return;
        strokes.current = ink.strokes;
        inkChanged(false);
        requestAnimationFrame(() => board.current?.fit());
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  /**
   * One picture of the board for the AI: only on Submit, and only when the device reading is unsure.
   * The free-form lines are laid out one per ruled row, in writing order, so row n is line n.
   */
  const readWithAi = async (): Promise<string[] | null> => {
    const ls = groupLines(strokes.current).slice(0, 30);
    if (!ls.length) return null;
    const RH = 80;
    const W = 900;
    const out = document.createElement('canvas');
    out.width = W;
    out.height = ls.length * RH;
    const g = out.getContext('2d')!;
    g.fillStyle = '#1F2A24';
    g.fillRect(0, 0, out.width, out.height);
    g.strokeStyle = 'rgba(255,255,255,0.15)';
    g.lineWidth = 1;
    for (let i = 1; i < ls.length; i++) {
      g.beginPath();
      g.moveTo(0, i * RH);
      g.lineTo(W, i * RH);
      g.stroke();
    }
    g.strokeStyle = '#F4F2ED';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    ls.forEach((l, i) => {
      const { minX, minY, maxX, maxY } = l.box;
      const s = Math.min(1.4, (RH - 16) / Math.max(1, maxY - minY), (W - 32) / Math.max(1, maxX - minX));
      g.save();
      g.translate(16, i * RH + (RH - (maxY - minY) * s) / 2);
      g.scale(s, s);
      g.translate(-minX, -minY);
      g.lineWidth = Math.max(2.4 / s, 3.2);
      for (const st of l.strokes) {
        g.beginPath();
        st.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        if (st.length === 1) g.lineTo(st[0].x + 0.1, st[0].y);
        g.stroke();
      }
      g.restore();
    });
    // A small JPEG (a few tens of KB on 3G).
    const image = out.toDataURL('image/jpeg', 0.7);
    const r = await api<{ lines: Array<{ row: number; expr: string }> }>('/ai/studio/recognise', { method: 'POST', body: { image }, timeoutMs: 45_000 });
    const next = Array(ls.length).fill('') as string[];
    for (const l of r.lines) if (l.row >= 1 && l.row <= ls.length) next[l.row - 1] = l.expr;
    return next;
  };

  /** Submit: check what the device read, line by line in writing order; ask the AI only if that reading is unsure. */
  const submit = async () => {
    if (!packReady) return;
    setNotice(null);
    const ls = groupLines(strokes.current);
    const rows = ls.map((l) => readLine(l.strokes, lineHeight(l)));
    let working = rows.map((r) => r.text);
    let unsureRow = rows.some((r) => r.unsure);
    if (packReady) {
      setBusy('read');
      await runModel();
      setBusy(null);
      const model = ls.map((l) => modelCache.current.get(lineKey(l)));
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
    setFullscreen(false);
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

  const task = t(`studio.task.${exercise.kind}`, { expr: exercise.prompt });
  const hasInk = reading.some((r) => r.text);
  /** What the device reads, line by line in writing order (model reading when the pack is installed). */
  const readingList = (compact: boolean) =>
    hasInk ? (
      <ol className={cn('font-mono text-base', compact ? 'flex flex-wrap gap-x-5 gap-y-1' : 'flex flex-col gap-0.5')}>
        {reading.map((r, i) => {
          if (!r.text) return null;
          const model = packReady && inkLines[i] ? modelReads.get(lineKey(inkLines[i])) : undefined;
          return (
            <li key={i} className="flex gap-2">
              <span className="min-w-5 text-right font-sans text-sm font-bold text-accent-strong">{i + 1}</span>
              {model ? (
                <span className={cn(model.confidence < MODEL_SURE && 'rounded bg-warning-soft text-warning-strong')}>{model.text}</span>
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
          );
        })}
      </ol>
    ) : (
      <p className="text-sm text-ink-muted">{t('studio.liveEmpty')}</p>
    );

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

      <div className="flex min-w-0 flex-col gap-4 rounded-xl bg-surface p-4 sm:p-5 md:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="font-display text-2xl font-extrabold">{task}</p>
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
          <div role="tabpanel" id="studio-panel-type" aria-labelledby="studio-tab-type">
            <ol className="flex flex-col gap-2" aria-label={t('studio.rows')}>
              {lines.map((line, i) => {
                const idx = filledIndex.get(i);
                const st = idx !== undefined ? status(idx) : null;
                const isFirstError = result !== null && idx !== undefined && idx === result.firstError;
                return (
                  <li key={i} className="flex items-center gap-3">
                    <span aria-hidden className="w-5 shrink-0 text-right text-sm font-bold text-ink-muted">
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
                        'min-h-12 min-w-0 flex-1 rounded-lg border-1.5 bg-surface px-3 font-mono text-lg',
                        isFirstError ? 'border-danger ring-4 ring-danger/30' : st?.ok ? 'border-success' : 'border-line-outline',
                      )}
                    />
                    <span className="w-5 shrink-0">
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
          </div>
        ) : (
          <div role="tabpanel" id="studio-panel-write" aria-labelledby="studio-tab-write" className="flex flex-col gap-3">
            {!packReady ? (
              <HandwritingPackGate pack={pack} online={online} onDownload={() => void getPack()} onType={() => {
                setMode('type');
                requestAnimationFrame(() => document.getElementById('studio-tab-type')?.focus());
              }} />
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                  <CloudCheck aria-hidden className="h-4 w-4 text-success" />
                  <span>{t('studio.pack.ready')}</span>
                  <Button size="sm" variant="tertiary" onClick={() => void dropPack()}>
                    {t('studio.pack.remove')}
                  </Button>
                </div>
              <p className="text-sm text-ink-muted">{t('studio.board.howTo')}</p>
              <div
                className={cn(full ? 'fixed inset-0 z-overlay flex flex-col bg-surface-canvas' : 'flex flex-col gap-3')}
                role={full ? 'dialog' : undefined}
                aria-modal={full || undefined}
                aria-label={full ? task : undefined}
              >
                {full && (
                  <div className="flex items-center gap-3 bg-surface px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] shadow-sm">
                    <p className="min-w-0 flex-1 font-display text-lg font-extrabold leading-6 md:text-xl">{task}</p>
                    <Button size="sm" variant="primary" icon={Check} loading={busy === 'read'} disabled={!hasInk} onClick={() => void submit()}>
                      {t('studio.submit')}
                    </Button>
                  </div>
                )}
                <Board
                  key={boardVersion}
                  handle={board}
                  ink={getInk}
                  onInk={setInk}
                  lines={inkLines}
                  fullscreen={full}
                  onFullscreen={setFullscreen}
                  className={full ? 'min-h-0 flex-1 rounded-none' : 'h-[min(68vh,560px)] min-h-[360px]'}
                />
                {full ? (
                  <div aria-live="polite" className="max-h-28 overflow-y-auto bg-surface px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
                    {readingList(true)}
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-3">
                      <Button variant="primary" icon={Check} loading={busy === 'read'} disabled={!hasInk} onClick={() => void submit()}>
                        {t('studio.submit')}
                      </Button>
                      <p className="text-sm text-ink-muted">{aiReady ? t('studio.submitNote') : t('studio.submitNoteOffline')}</p>
                    </div>
                    <div aria-live="polite" className="flex flex-col gap-1 rounded-lg bg-surface-sunken p-3">
                      <p className="text-xs font-bold text-ink-muted">{t('studio.liveReading')}</p>
                      {readingList(false)}
                    </div>
                  </>
                )}
              </div>
              </>
            )}
          </div>
        )}

        {notice && <Banner tone="info" title={notice} onDismiss={() => setNotice(null)} />}

        {(mode === 'type' || packReady) && <div className="flex flex-wrap gap-2">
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
        </div>}
        {mode === 'write' && packReady && <p className="text-sm text-ink-muted">{t('studio.writeThenRead')}</p>}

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
