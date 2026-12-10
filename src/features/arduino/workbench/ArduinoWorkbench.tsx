import { contentText } from '../../../i18n/content';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CaretUp,
  Check,
  ChevronDown,
  Circuitry,
  Copy,
  CornersIn,
  CornersOut,
  FrameCorners,
  Lightning,
  Play,
  RotateCcw,
  RotateCw,
  Stop,
  Tag,
  X,
  ZoomIn,
  ZoomOut,
  type IconComponent,
} from '../../../components/ui/icons';
import { Tabs, panelId, tabId } from '../../../components/ui/Tabs';
import { Button } from '../../../components/ui/Button';
import type { LessonCapabilities, LessonSection, LessonTab, SimPart } from '../../../shared/lessonPackage';
import type { Course } from '../../../data/types';
import { allLessons, lessonKey } from '../../../lib/progress';
import { lessonPath } from '../../../lib/recommend';
import { cn } from '../../../lib/cn';
import { useSettings } from '../../../state/settings';
import { Block, CapabilityBadges, StructuredLesson } from '../../learn/StructuredLesson';
import { LessonDiagram } from '../Diagrams';
import { pinNumber, Runner, Sketch, SketchError, type BoardInputs } from '../interpreter';
import { BenchScene, LED_HEX, type Callout, type CameraView } from './scene';
import { LessonThumb } from './LessonThumb';
import { PartsTray, type BenchItem } from './PartsTray';
import { useFullscreen } from '../../../lib/fullscreen';

/** TMP36: 10 mV/°C with 0.5 V at 0 °C, read on a 5 V / 1024-step ADC. */
const tmp36Raw = (celsius: number) => Math.round(((0.5 + celsius / 100) / 5) * 1024);

function initialInputs(parts: SimPart[]): BoardInputs {
  const inputs: BoardInputs = { pressed: new Set(), analog: {}, distanceCm: {} };
  for (const p of parts) {
    if (p.kind === 'pot') inputs.analog[pinNumber(p.pin)] = 512;
    if (p.kind === 'sensor') {
      const v = p.initial ?? (p.min + p.max) / 2;
      inputs.analog[pinNumber(p.pin)] = p.model === 'tmp36' ? tmp36Raw(v) : Math.round(v);
    }
    if (p.kind === 'ultrasonic') inputs.distanceCm[p.echo] = 100;
  }
  return inputs;
}

/** What a part's slider starts at: °C or the sensor's own unit, 0–1023 for a knob, cm for distance. */
const startValue = (p: SimPart) => (p.kind === 'sensor' ? (p.initial ?? (p.min + p.max) / 2) : p.kind === 'pot' ? 512 : p.kind === 'ultrasonic' ? 100 : undefined);
const fromLesson = (parts: SimPart[]): BenchItem[] => parts.map((part, i) => ({ uid: i + 1, part, plugged: true }));
const initialDisplay = (items: BenchItem[]) =>
  Object.fromEntries(items.flatMap((i) => (startValue(i.part) === undefined ? [] : [[i.uid, startValue(i.part)!]]))) as Record<number, number>;

/**
 * Point the sketch's inputs at the bench as it is now (mutated in place: the running sketch holds this object).
 * An unplugged sensor or knob leaves its analog pin floating: it reads drifting noise, as a real board does.
 * An unplugged distance sensor never answers (pulseIn times out); an unplugged button is never pressed.
 * Returns the floating analog pins.
 */
function syncInputs(inputs: BoardInputs, items: BenchItem[], display: Record<number, number>): number[] {
  for (const k of Object.keys(inputs.analog)) delete inputs.analog[Number(k)];
  for (const k of Object.keys(inputs.distanceCm)) delete inputs.distanceCm[Number(k)];
  const buttons = new Set<number>();
  const floating = new Set<number>();
  for (const { uid, part: p, plugged } of items) {
    const v = display[uid] ?? startValue(p) ?? 0;
    if (p.kind === 'pot' || p.kind === 'sensor') {
      const a = pinNumber(p.pin);
      if (!plugged) floating.add(a);
      else inputs.analog[a] = p.kind === 'sensor' && p.model === 'tmp36' ? tmp36Raw(v) : Math.round(v);
    }
    if (p.kind === 'ultrasonic' && plugged) inputs.distanceCm[p.echo] = v;
    if (p.kind === 'button' && plugged) buttons.add(p.pin);
  }
  for (const pin of [...inputs.pressed]) if (!buttons.has(pin)) inputs.pressed.delete(pin);
  const out = [...floating].filter((a) => !(a in inputs.analog));
  for (const a of out) inputs.analog[a] = 512;
  return out;
}

/** Cream drafting-table backdrop with a fine blueprint grid. */
const STAGE_STYLE: CSSProperties = {
  backgroundColor: '#f3ecdf',
  backgroundImage:
    'linear-gradient(rgba(40,80,120,0.10) 1px, transparent 1px), linear-gradient(90deg, rgba(40,80,120,0.10) 1px, transparent 1px), linear-gradient(rgba(40,80,120,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(40,80,120,0.05) 1px, transparent 1px)',
  backgroundSize: '120px 120px, 120px 120px, 24px 24px, 24px 24px',
};
const LCD_STYLE: CSSProperties = { background: '#9fd46c', color: '#14320a' };
const hexCss = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const DASH = '4 4';
const NL = '\n';
const SEP = '|';

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

type Loose = (key: string, opts?: Record<string, unknown>) => string;

interface StripProps {
  course: Course;
  completed: string[];
  currentKey: string;
}

interface Props {
  title: string;
  sections: LessonSection[];
  caps: LessonCapabilities;
  savedCode?: string;
  onRun?: (code: string) => void;
  /** The course's lessons along the bottom (enrolled learners). */
  strip?: StripProps;
}

/**
 * The Arduino workbench: a 3D bench with the board, breadboard and this lesson's parts, labelled
 * with callouts; the lesson guide beside it; a code editor with a serial monitor; and the lesson strip.
 * Everything runs on the device (the sketch interpreter and three.js), so it works offline.
 */
export default function ArduinoWorkbench(props: Props) {
  const [webgl] = useState(hasWebGL);
  const [failed, setFailed] = useState(false);
  if (!webgl || failed) {
    return <StructuredLesson sections={props.sections} caps={props.caps} savedCode={props.savedCode} onRun={props.onRun} />;
  }
  return <Workbench {...props} onFail={() => setFailed(true)} />;
}

function Workbench({ title, sections, caps, savedCode, onRun, strip, onFail }: Props & { onFail: () => void }) {
  const { t, i18n } = useTranslation();
  const partLabel = (label: string | undefined) => label === undefined ? undefined : contentText(label, i18n.language);
  const tl = t as unknown as Loose;
  const id = useId();
  const { settings } = useSettings();

  const simBlock = useMemo(() => {
    for (const s of sections) for (const b of s.blocks) if (b.type === 'simulator') return b;
    return null;
  }, [sections]);
  // A refreshed lesson package is a new object with the same parts: key the 3D scene on their content.
  const partsKey = JSON.stringify(simBlock?.parts ?? []);
  const lessonParts = useMemo(() => JSON.parse(partsKey) as SimPart[], [partsKey]);
  // The learner's bench: starts as the lesson's parts; they can rewire, unplug, remove and add parts.
  const [bench, setBench] = useState(() => ({ key: partsKey, items: fromLesson(lessonParts) }));
  const [display, setDisplay] = useState<Record<number, number>>(() => initialDisplay(bench.items));
  if (bench.key !== partsKey) {
    const items = fromLesson(lessonParts);
    setBench({ key: partsKey, items });
    setDisplay(initialDisplay(items));
  }
  const items = bench.key === partsKey ? bench.items : fromLesson(lessonParts);
  const benchKey = JSON.stringify(items.map((i) => [i.part, i.plugged]));
  const parts = useMemo(() => (JSON.parse(benchKey) as Array<[SimPart, boolean]>).map(([p]) => p), [benchKey]);
  const unplugged = useMemo(() => new Set((JSON.parse(benchKey) as Array<[SimPart, boolean]>).flatMap(([, on], i) => (on ? [] : [i]))), [benchKey]);
  const benchChanged = benchKey !== JSON.stringify(lessonParts.map((p) => [p, true]));
  const sketch = simBlock?.sketch ?? '';
  const diagram = useMemo(() => {
    for (const s of sections) for (const b of s.blocks) if (b.type === 'diagram') return b;
    return null;
  }, [sections]);

  // ---------- state ----------
  const [tab, setTab] = useState<LessonTab>(sections[0]?.id ?? 'overview');
  const [code, setCode] = useState(savedCode ?? sketch);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<{ message: string; line: number } | null>(null);
  const [serial, setSerial] = useState<string[]>([]);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [pressed, setPressed] = useState<number[]>([]);
  const [outputs, setOutputs] = useState<string>('');
  const [lcd, setLcd] = useState<string | null>(null);
  const [labels, setLabels] = useState(true);
  const [flow, setFlow] = useState(false);
  const [schematic, setSchematic] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [callouts, setCallouts] = useState<Callout[]>([]);
  const [full, setFull] = useFullscreen();

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasHost = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<BenchScene | null>(null);
  const inputs = useRef<BoardInputs>(initialInputs(lessonParts));
  /** Analog pins left floating by unplugged parts (they read noise). */
  const floating = useRef<number[]>([]);
  /** The camera, kept when the bench is rebuilt after a change to its parts. */
  const lastView = useRef<{ key: string; view: CameraView } | null>(null);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  });
  const runner = useRef<Runner | null>(null);
  const runningRef = useRef(false);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lineRefs = useRef<Record<string, SVGPathElement | null>>({});
  const dotRefs = useRef<Record<string, SVGCircleElement | null>>({});
  const labelsRef = useRef(labels);
  const flowRef = useRef(flow);
  const gutterRef = useRef<HTMLPreElement>(null);
  const serialRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    labelsRef.current = labels;
  }, [labels]);

  const stop = useCallback(() => {
    runningRef.current = false;
    if (sceneRef.current) sceneRef.current.running = false;
    setRunning(false);
  }, []);

  // ---------- the 3D scene ----------
  useEffect(() => {
    const host = canvasHost.current;
    const stage = stageRef.current;
    if (!host || !stage) return;
    let scene: BenchScene;
    try {
      scene = new BenchScene(stage, {
        parts,
        inputs: inputs.current,
        lite: settings.liteMode,
        unplugged,
        view: lastView.current?.key === partsKey ? lastView.current.view : undefined,
        onInput: (part, value) => {
          const uid = itemsRef.current[part]?.uid;
          if (uid !== undefined) setDisplay((d) => ({ ...d, [uid]: value }));
        },
        onPress: () => setPressed([...inputs.current.pressed]),
      });
    } catch {
      onFail();
      return;
    }
    // The renderer adds its canvas to the stage; move it into the canvas layer.
    const canvas = stage.querySelector('canvas');
    if (canvas) host.appendChild(canvas);
    sceneRef.current = scene;
    // Lite mode toggled mid-run: the new scene picks up the sketch that is running.
    scene.board = runner.current?.sketch.board ?? null;
    scene.running = runningRef.current;
    scene.setFlow(flowRef.current);
    setCallouts([...scene.callouts]);

    let printed = -1;
    let sinceUi = 0;
    scene.tick = (dt) => {
      // Floating inputs drift: an unplugged sensor's pin picks up noise.
      for (const a of floating.current) inputs.current.analog[a] = Math.round(Math.min(900, Math.max(120, (inputs.current.analog[a] ?? 512) + (Math.random() - 0.5) * 80)));
      const r = runner.current;
      if (runningRef.current && r) {
        try {
          r.advance(dt);
        } catch (e) {
          setError({ message: e instanceof SketchError ? e.message : String(e), line: e instanceof SketchError ? e.line : 0 });
          runningRef.current = false;
          scene.running = false;
          setRunning(false);
        }
      }
      const b = scene.board;
      if (b && b.printed !== printed) {
        printed = b.printed;
        setSerial(b.serial.slice());
      }
      sinceUi += dt;
      if (sinceUi > 250) {
        sinceUi = 0;
        if (r && runningRef.current) setSeconds(Math.floor(r.sketch.time / 1e6));
        setOutputs(outputSignature(parts, b, unplugged));
        setLcd(b?.lcd ? b.lcd.lines.join(NL) : null);
      }
    };
    scene.afterRender = () => layoutCallouts(scene, stageRef.current, labelsRef.current, { cards: cardRefs.current, lines: lineRefs.current, dots: dotRefs.current });
    return () => {
      lastView.current = { key: partsKey, view: scene.getView() };
      scene.dispose();
      sceneRef.current = null;
    };
    // The scene belongs to the bench's parts; Lite mode rebuilds it with cheaper rendering.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, unplugged, settings.liteMode]);

  /** The learner changed the bench: rebuild it and point the sketch's inputs at the new parts. */
  const changeBench = (next: BenchItem[], added?: BenchItem) => {
    const nextDisplay = { ...display };
    if (added && startValue(added.part) !== undefined) nextDisplay[added.uid] = startValue(added.part)!;
    floating.current = syncInputs(inputs.current, next, nextDisplay);
    setPressed([...inputs.current.pressed]);
    setDisplay(nextDisplay);
    setBench({ key: partsKey, items: next });
  };
  const resetBench = () => {
    const next = fromLesson(lessonParts);
    const nextDisplay = initialDisplay(next);
    floating.current = syncInputs(inputs.current, next, nextDisplay);
    setPressed([...inputs.current.pressed]);
    setDisplay(nextDisplay);
    setBench({ key: partsKey, items: next });
  };

  useEffect(() => {
    flowRef.current = flow;
    sceneRef.current?.setFlow(flow);
  }, [flow]);

  useEffect(() => {
    const el = serialRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [serial]);

  // ---------- running the sketch ----------
  const start = () => {
    setError(null);
    let sk: Sketch;
    try {
      sk = new Sketch(code, inputs.current);
    } catch (e) {
      if (e instanceof SketchError) setError({ message: e.message, line: e.line });
      else setError({ message: String(e), line: 0 });
      return;
    }
    onRun?.(code);
    runner.current = new Runner(sk);
    setSerial([]);
    setSeconds(0);
    if (sceneRef.current) {
      sceneRef.current.board = sk.board;
      sceneRef.current.running = true;
    }
    runningRef.current = true;
    setRunning(true);
  };

  const resetCode = () => {
    stop();
    setCode(sketch);
    setError(null);
    setSerial([]);
    setSeconds(null);
    if (sceneRef.current) sceneRef.current.board = null;
  };

  const press = (pin: number, down: boolean) => {
    if (down && !items.some((i) => i.plugged && i.part.kind === 'button' && i.part.pin === pin)) return;
    if (down) inputs.current.pressed.add(pin);
    else inputs.current.pressed.delete(pin);
    setPressed([...inputs.current.pressed]);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable: nothing to do */
    }
  };

  const lineCount = code.split('\n').length;
  const gutter = useMemo(() => Array.from({ length: lineCount }, (_, i) => i + 1), [lineCount]);
  const status = running ? t('bench.try.running', { seconds: seconds ?? 0 }) : error ? t('bench.try.failed') : seconds !== null ? t('bench.try.stopped') : t('bench.try.ready');

  const current = sections.find((s) => s.id === tab) ?? sections[0];
  const base = `${id}-bench-tabs`;
  type ViewId = 'left' | 'right' | 'tiltUp' | 'tiltDown' | 'zoomOut' | 'zoomIn' | 'reset' | 'labels' | 'flow' | 'schematic' | 'full';
  /** Phones drag to turn and tilt and pinch to zoom, so those buttons show from tablet width up. */
  const wideOnly: ViewId[] = ['left', 'right', 'tiltUp', 'tiltDown', 'zoomOut', 'zoomIn'];
  const view: Array<{ id: ViewId; icon: IconComponent; pressed?: boolean }> = [
    { id: 'left', icon: RotateCcw },
    { id: 'right', icon: RotateCw },
    { id: 'tiltUp', icon: CaretUp },
    { id: 'tiltDown', icon: ChevronDown },
    { id: 'zoomOut', icon: ZoomOut },
    { id: 'zoomIn', icon: ZoomIn },
    { id: 'reset', icon: FrameCorners },
    { id: 'labels', icon: Tag, pressed: labels },
  ];
  if (parts.length) view.push({ id: 'flow', icon: Lightning, pressed: flow });
  if (diagram) view.push({ id: 'schematic', icon: Circuitry, pressed: schematic });
  view.push({ id: 'full', icon: full ? CornersIn : CornersOut, pressed: full });
  const onView = (v: ViewId) => {
    const sc = sceneRef.current;
    if (v === 'left') sc?.rotate(-1);
    else if (v === 'right') sc?.rotate(1);
    else if (v === 'tiltUp') sc?.tilt(-1);
    else if (v === 'tiltDown') sc?.tilt(1);
    else if (v === 'zoomOut') sc?.zoom(1.2);
    else if (v === 'zoomIn') sc?.zoom(0.83);
    else if (v === 'reset') sc?.resetView();
    else if (v === 'labels') setLabels((x) => !x);
    else if (v === 'flow') setFlow((x) => !x);
    else if (v === 'full') setFull(!full);
    else setSchematic((x) => !x);
  };

  const outputChips = outputs ? outputs.split('\n') : [];

  return (
    <div className="flex flex-col gap-5">
      <CapabilityBadges caps={caps} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_25rem]">
        {/* The bench (fills the screen in full-screen mode) */}
        <div
          className={cn('flex min-w-0 flex-col gap-3', full && 'fixed inset-0 z-overlay gap-0 bg-surface-canvas')}
          role={full ? 'dialog' : undefined}
          aria-modal={full || undefined}
          aria-label={full ? title : undefined}
        >
          {full && (
            <div className="flex items-center gap-2 border-b-2 border-ink bg-surface px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
              <p className="mr-auto min-w-0 flex-1 truncate font-bold">{title}</p>
              <p className="hidden font-mono text-xs text-ink-secondary sm:block">{status}</p>
              {simBlock && serial.length > 0 && (
                <p className="max-w-40 truncate rounded-md bg-[#1d2027] px-2 py-1 font-mono text-xs text-[#e8eaee]" title={t('bench.try.serial')}>
                  {serial[serial.length - 1]}
                </p>
              )}
              {simBlock &&
                (running ? (
                  <Button size="sm" icon={Stop} onClick={stop}>
                    {t('bench.try.stop')}
                  </Button>
                ) : (
                  <Button size="sm" variant="primary" icon={Play} onClick={start}>
                    {t('bench.try.run')}
                  </Button>
                ))}
              <button
                type="button"
                onClick={() => setFull(false)}
                aria-label={t('bench.view.exitFull')}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-accent hover:bg-surface-sunken"
              >
                <CornersIn aria-hidden className="h-5 w-5" />
                <span aria-hidden className="hidden sm:inline">
                  {t('bench.view.exitFull')}
                </span>
              </button>
            </div>
          )}
          <div
            ref={stageRef}
            tabIndex={0}
            role="application"
            aria-label={t('bench.stageLabel', { title })}
            aria-describedby={`${id}-hint`}
            style={STAGE_STYLE}
            className={cn(
              'relative overflow-hidden border-ink focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-accent',
              full ? 'min-h-0 flex-1 border-y-0 focus-visible:outline-offset-[-4px]' : 'h-[58vh] min-h-[380px] rounded-xl border-2 lg:h-[64vh] lg:max-h-[720px]',
            )}
          >
            <div ref={canvasHost} className="absolute inset-0" />

            {/* Callouts: cards joined to the parts by dashed leader lines. */}
            <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
              {callouts.map((c) => (
                <g key={c.id}>
                  <path
                    ref={(el) => {
                      lineRefs.current[c.id] = el;
                    }}
                    fill="none"
                    stroke="#22252b"
                    strokeWidth="1.5"
                    strokeDasharray={DASH}
                    className="transition-opacity duration-fast"
                  />
                  <circle
                    ref={(el) => {
                      dotRefs.current[c.id] = el;
                    }}
                    r="4"
                    fill="#fff"
                    stroke="#22252b"
                    strokeWidth="2"
                    className="transition-opacity duration-fast"
                  />
                </g>
              ))}
            </svg>
            <ul className="pointer-events-none absolute inset-0" aria-label={t('bench.view.labels')}>
              {callouts.map((c) => (
                <li key={c.id}>
                  <div
                    ref={(el) => {
                      cardRefs.current[c.id] = el;
                    }}
                    className="absolute left-0 top-0 rounded-lg border-1.5 border-ink bg-surface px-3 py-2 opacity-0 shadow-hard transition-opacity duration-fast"
                  >
                    <p className="text-sm font-bold leading-5 text-ink">{tl(`bench.callouts.${c.key}.title`, c.vars)}</p>
                    <p className="text-xs leading-4 text-ink-secondary">{tl(`bench.callouts.${c.key}.body`, c.vars)}</p>
                  </div>
                </li>
              ))}
            </ul>

            {schematic && diagram && (
              <div className="absolute inset-x-3 top-3 z-10 mx-auto max-w-md rounded-xl border-2 border-ink bg-surface p-3 shadow-hard">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="font-bold">{t('bench.schematic')}</p>
                  <button
                    type="button"
                    onClick={() => setSchematic(false)}
                    aria-label={t('bench.closeSchematic')}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface-sunken"
                  >
                    <X aria-hidden className="h-5 w-5" />
                  </button>
                </div>
                <LessonDiagram id={diagram.diagram} caption={diagram.caption} />
              </div>
            )}

            {/* View controls */}
            <div
              className="absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-full border-2 border-ink bg-surface p-1 shadow-hard [scrollbar-width:none]"
              role="toolbar"
              aria-label={t('bench.view.toolbar')}
            >
              {view.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onView(v.id)}
                  aria-label={v.id === 'full' && full ? t('bench.view.exitFull') : t(`bench.view.${v.id}`)}
                  aria-pressed={v.pressed}
                  title={v.id === 'full' && full ? t('bench.view.exitFull') : t(`bench.view.${v.id}`)}
                  className={cn(
                    'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink hover:bg-surface-sunken',
                    wideOnly.includes(v.id) && 'hidden sm:inline-flex',
                    v.pressed && 'bg-ink text-ink-inverse hover:bg-ink',
                  )}
                >
                  <v.icon aria-hidden className="h-5 w-5" />
                </button>
              ))}
            </div>
            <p
              id={`${id}-hint`}
              className="pointer-events-none absolute left-1/2 top-3 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-surface/80 px-2 py-1 font-mono text-xs text-ink-secondary md:block"
            >
              {t('bench.hint')}
            </p>
          </div>

          <div className={cn('flex flex-col gap-3', full && 'max-h-[32vh] overflow-y-auto border-t-2 border-ink p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]')}>
            {flow && <p className="text-sm text-ink-secondary">{t('bench.flowNote')}</p>}

            {/* Inputs the learner controls (also clickable in 3D), and what the board is doing. */}
            {parts.length > 0 && (
              <div className="flex flex-wrap items-stretch gap-3">
                {items.map(({ uid, part: p, plugged }) => {
                  if (p.kind === 'button')
                    return (
                      <button
                        key={uid}
                        type="button"
                        disabled={!plugged}
                        aria-pressed={pressed.includes(p.pin)}
                        onPointerDown={() => press(p.pin, true)}
                        onPointerUp={() => press(p.pin, false)}
                        onPointerLeave={() => pressed.includes(p.pin) && press(p.pin, false)}
                        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && press(p.pin, true)}
                        onKeyUp={() => press(p.pin, false)}
                        className={cn(
                          'flex min-h-12 min-w-28 flex-col items-center justify-center rounded-lg border-2 px-3 py-2 text-sm font-bold disabled:border-dashed disabled:opacity-60',
                          pressed.includes(p.pin) ? 'border-accent bg-accent-soft' : 'border-ink bg-surface',
                        )}
                      >
                        {partLabel(p.label) ?? t('sim.buttonPin', { pin: p.pin })}
                        <span className="text-xs font-normal text-ink-muted">{plugged ? t('sim.hold') : t('bench.parts.unplugged')}</span>
                      </button>
                    );
                  if (p.kind === 'pot' || p.kind === 'sensor' || p.kind === 'ultrasonic') {
                    const isSensor = p.kind === 'sensor';
                    const min = isSensor ? p.min : p.kind === 'pot' ? 0 : 2;
                    const max = isSensor ? p.max : p.kind === 'pot' ? 1023 : 400;
                    const label = p.kind === 'pot' ? (partLabel(p.label) ?? t('sim.pot')) : p.kind === 'ultrasonic' ? (partLabel(p.label) ?? t('sim.distance')) : partLabel(p.label)!;
                    const unit = isSensor ? (p.unit ?? '') : p.kind === 'ultrasonic' ? t('sim.cm') : '';
                    return (
                      <label
                        key={uid}
                        className={cn(
                          'flex min-w-52 flex-1 flex-col gap-1 rounded-lg border-1.5 bg-surface p-3 text-sm font-semibold',
                          plugged ? 'border-line' : 'border-dashed border-warning-strong',
                        )}
                      >
                        <span>{plugged ? t('sim.sliderLabel', { label, value: display[uid], unit }) : t('bench.parts.floating', { label })}</span>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          disabled={!plugged}
                          value={display[uid] ?? min}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setDisplay((d) => ({ ...d, [uid]: v }));
                            if (p.kind === 'ultrasonic') inputs.current.distanceCm[p.echo] = v;
                            else inputs.current.analog[pinNumber(p.pin)] = p.kind === 'sensor' && p.model === 'tmp36' ? tmp36Raw(v) : v;
                          }}
                          className="h-11 w-full accent-accent"
                        />
                      </label>
                    );
                  }
                  return null;
                })}
                {outputChips.length > 0 && (
                  <ul className="flex flex-wrap items-center gap-2" aria-label={t('bench.outputs')}>
                    {outputChips.map((line) => {
                      const [kind, a, b] = line.split(SEP);
                      const text =
                        kind === 'led'
                          ? t('bench.ledState', { pin: a, state: Number(b) > 0 ? t('sim.on', { percent: b }) : t('sim.off') })
                          : kind === 'rgb'
                            ? t('sim.rgbValue', { r: a.split(',')[0], g: a.split(',')[1], b: a.split(',')[2] })
                            : kind === 'tone'
                              ? Number(a) > 0
                                ? t('sim.hz', { hz: a })
                                : t('sim.silent')
                              : kind === 'servo'
                                ? t('sim.servo', { angle: a })
                                : '';
                      if (!text) return null;
                      return (
                        <li key={line} className="flex items-center gap-2 rounded-full border-1.5 border-line bg-surface px-3 py-1 text-sm font-semibold">
                          {kind === 'led' && (
                            <span aria-hidden className="h-3 w-3 rounded-full border border-ink/40" style={{ background: b !== '0' ? ledCss(a, parts) : 'transparent' }} />
                          )}
                          {text}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
            {parts.some((p, i) => p.kind === 'lcd' && !unplugged.has(i)) && <LcdReadout text={lcd} />}
            {simBlock && <PartsTray items={items} onChange={changeBench} changed={benchChanged} onReset={resetBench} />}
          </div>
        </div>

        {/* The lesson guide */}
        <section
          aria-label={t('bench.info')}
          className="flex min-w-0 flex-col gap-3 rounded-xl border-2 border-ink bg-surface p-4 shadow-hard xl:max-h-[min(calc(64vh+6rem),810px)] xl:overflow-y-auto [&>*]:shrink-0"
        >
          {sections.length > 1 && (
            <Tabs idBase={base} label={t('lesson.tabs.label')} tabs={sections.map((s) => ({ id: s.id, label: t(`lesson.tabs.${s.id}`) }))} value={tab} onChange={setTab} />
          )}
          <article
            id={panelId(base, current.id)}
            role={sections.length > 1 ? 'tabpanel' : undefined}
            aria-labelledby={sections.length > 1 ? tabId(base, current.id) : undefined}
            className="flex flex-col gap-4 text-base leading-7 text-ink-secondary"
          >
            {current.blocks.some((b) => b.type === 'simulator') && <p className="rounded-lg bg-accent-soft p-3 text-sm text-ink">{t('bench.codeNote')}</p>}
            {current.blocks
              .filter((b) => b.type !== 'simulator')
              .map((b, i) => (
                <Block key={`${current.id}-${i}`} block={b} />
              ))}
          </article>
        </section>
      </div>

      {/* Try it yourself */}
      {simBlock && (
        <section aria-labelledby={`${id}-try`} className="flex flex-col gap-3 rounded-xl border-2 border-ink bg-surface p-4 shadow-hard">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`${id}-try`} className="mr-auto text-xl font-bold">
              {t('bench.try.title')}
            </h2>
            {running ? (
              <Button size="sm" icon={Stop} onClick={stop}>
                {t('bench.try.stop')}
              </Button>
            ) : (
              <Button size="sm" variant="primary" icon={Play} onClick={start}>
                {t('bench.try.run')}
              </Button>
            )}
            <Button size="sm" variant="tertiary" icon={copied ? Check : Copy} onClick={copy}>
              {copied ? t('bench.try.copied') : t('bench.try.copy')}
            </Button>
            <Button size="sm" variant="tertiary" icon={expanded ? CornersIn : CornersOut} onClick={() => setExpanded((v) => !v)}>
              {expanded ? t('bench.try.collapse') : t('bench.try.expand')}
            </Button>
            <Button size="sm" variant="tertiary" icon={RotateCcw} onClick={resetCode}>
              {t('bench.try.reset')}
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className={cn('flex overflow-hidden rounded-lg bg-[#1d2027] font-mono text-sm leading-6', expanded ? 'h-[36rem]' : 'h-80')}>
              <pre ref={gutterRef} aria-hidden className="shrink-0 select-none overflow-hidden px-3 py-3 text-right text-[#6b7280]">
                {gutter.map((n) => (
                  <span key={n} className={cn('block', error?.line === n && 'rounded bg-danger-strong px-1 text-white')}>
                    {n}
                  </span>
                ))}
              </pre>
              <label htmlFor={`${id}-code`} className="sr-only">
                {t('bench.try.codeLabel')}
              </label>
              <textarea
                id={`${id}-code`}
                value={code}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                wrap="off"
                onChange={(e) => setCode(e.target.value)}
                onScroll={(e) => {
                  if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                }}
                className="min-w-0 flex-1 resize-none bg-transparent py-3 pr-3 text-[#e8eaee] caret-[#f2c12e] focus:outline-none"
              />
            </div>
            <div className="flex min-h-48 flex-col overflow-hidden rounded-lg border-1.5 border-line">
              <div className="flex items-center gap-2 border-b border-line bg-surface-sunken px-3 py-2">
                <p className="mr-auto text-sm font-bold">{t('bench.try.serial')}</p>
                <span className={cn('h-2.5 w-2.5 rounded-full', running ? 'bg-success' : error ? 'bg-danger-strong' : 'bg-line-outline')} aria-hidden />
                <button type="button" onClick={() => setSerial([])} className="rounded px-2 text-sm font-semibold text-ink-secondary hover:bg-surface">
                  {t('bench.try.clear')}
                </button>
              </div>
              <p role="status" className="border-b border-line px-3 py-1.5 font-mono text-xs text-ink-secondary">
                {status}
              </p>
              <pre ref={serialRef} aria-live="off" className={cn('flex-1 overflow-auto p-3 font-mono text-xs leading-5', expanded ? 'max-h-[30rem]' : 'max-h-64')}>
                {serial.length ? serial.join('\n') : t('bench.try.empty')}
              </pre>
            </div>
          </div>
          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-lg bg-danger-soft p-3 text-sm text-ink">
              <AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-danger-strong" />
              <span>{error.line ? t('sim.errorLine', { line: error.line, message: error.message }) : error.message}</span>
            </p>
          )}
          <p className="text-xs text-ink-muted">{t('sim.note')}</p>
        </section>
      )}

      {strip && <LessonStrip {...strip} />}
    </div>
  );
}

interface LayoutRefs {
  cards: Record<string, HTMLDivElement | null>;
  lines: Record<string, SVGPathElement | null>;
  dots: Record<string, SVGCircleElement | null>;
}

// ---------- callout layout (runs every frame, writes straight to the DOM) ----------
function layoutCallouts(scene: BenchScene, stage: HTMLDivElement | null, show_: boolean, refs: LayoutRefs) {
  if (!stage) return;
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  const show = show_ && W >= 520;
  const compact = W < 820;
  const cardW = compact ? 138 : 196;
  const placed = scene.callouts.map((c) => ({ c, p: scene.project(c.at), h: refs.cards[c.id]?.offsetHeight ?? 60 }));
  for (const side of ['left', 'right'] as const) {
    const group = placed.filter(({ p }) => (side === 'left' ? p.x < W / 2 : p.x >= W / 2)).sort((a, b) => a.p.y - b.p.y);
    let y = 12;
    const ys = group.map(({ p, h }) => {
      const want = Math.max(y, p.y - h / 2);
      y = want + h + 10;
      return want;
    });
    // Push back up if the column ran off the bottom.
    let overflow = y - 10 - (H - 56);
    for (let i = ys.length - 1; i >= 0 && overflow > 0; i--) {
      const room = i === 0 ? ys[0] - 12 : ys[i] - (ys[i - 1] + group[i - 1].h + 10);
      const move = Math.min(overflow, Math.max(0, room));
      for (let j = i; j < ys.length; j++) ys[j] -= move;
      overflow -= move;
    }
    group.forEach(({ c, p, h }, i) => {
      const card = refs.cards[c.id];
      const line = refs.lines[c.id];
      const dot = refs.dots[c.id];
      const visible = show && p.visible;
      const x = side === 'left' ? 12 : W - cardW - 12;
      if (card) {
        card.style.width = `${cardW}px`;
        const body = card.lastElementChild as HTMLElement | null;
        if (body) body.style.display = compact ? 'none' : '';
        card.style.transform = `translate(${x}px, ${ys[i]}px)`;
        card.style.opacity = visible ? '1' : '0';
        card.style.visibility = visible ? 'visible' : 'hidden';
      }
      const ex = side === 'left' ? x + cardW : x;
      const ey = ys[i] + Math.min(h / 2, 22);
      if (line) {
        line.setAttribute('d', `M${ex} ${ey} L${p.x} ${p.y}`);
        line.style.opacity = visible ? '1' : '0';
      }
      if (dot) {
        dot.setAttribute('cx', String(p.x));
        dot.setAttribute('cy', String(p.y));
        dot.style.opacity = visible ? '1' : '0';
      }
    });
  }
}

/** LED colour for an output chip. */
function ledCss(pin: string, parts: SimPart[]) {
  const p = parts.find((x) => x.kind === 'led' && String(x.pin) === pin);
  return hexCss(p && p.kind === 'led' ? (LED_HEX[p.color] ?? LED_HEX.red) : LED_HEX.red);
}

/** One line per output part: "led|13|100", "rgb|255,0,0", "tone|440", "servo|90". */
function outputSignature(parts: SimPart[], b: BenchScene['board'], unplugged: ReadonlySet<number>) {
  const level = (pin: number) => (b ? (b.pwm[pin] !== undefined ? b.pwm[pin] / 255 : (b.digital[pin] ?? 0)) : 0);
  const out: string[] = [];
  for (const [i, p] of parts.entries()) {
    if (unplugged.has(i)) continue;
    if (p.kind === 'led') out.push(`led|${p.pin}|${Math.round(level(p.pin) * 10) * 10}`);
    if (p.kind === 'rgb') out.push(`rgb|${p.pins.map((pin) => Math.round(level(pin) * 255)).join(',')}`);
    if (p.kind === 'buzzer') out.push(`tone|${b?.tone && b.tone.pin === p.pin ? b.tone.freq : 0}`);
    if (p.kind === 'servo') out.push(`servo|${b?.servo[p.pin] ?? 90}`);
  }
  return out.join('\n');
}

/** The LCD's text, readable without the 3D view. */
function LcdReadout({ text }: { text: string | null }) {
  const { t } = useTranslation();
  if (text === null) return <p className="text-sm text-ink-muted">{t('bench.lcdOff')}</p>;
  return (
    <pre
      aria-label={t('bench.lcdState', { text: text.replace(NL, ' ').trim() })}
      style={LCD_STYLE}
      className="w-fit rounded-md border-4 border-ink p-2 font-mono text-base leading-6"
    >
      {text}
    </pre>
  );
}

function LessonStrip({ course, completed, currentKey }: StripProps) {
  const { t } = useTranslation();
  const lessons = allLessons(course);
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Scroll the strip sideways only (scrollIntoView would also scroll the page).
    const list = listRef.current;
    const el = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (list && el) list.scrollLeft = el.offsetLeft - list.offsetLeft - (list.clientWidth - el.offsetWidth) / 2;
  }, [currentKey]);
  const done = lessons.filter((l) => completed.includes(l.key)).length;
  return (
    <nav aria-label={t('bench.lessons.label')} className="flex flex-col gap-3 rounded-xl border-2 border-ink p-4" style={STAGE_STYLE}>
      <div className="flex items-center gap-3">
        <h2 className="font-mono text-sm font-bold uppercase tracking-widest text-ink">{t('bench.lessons.title')}</h2>
        <span className="rounded-full border-1.5 border-ink bg-surface px-3 py-0.5 font-mono text-xs font-bold">
          {t('bench.lessons.progress', { done, total: lessons.length })}
        </span>
      </div>
      <ol ref={listRef} className="flex snap-x gap-3 overflow-x-auto pb-2">
        {lessons.map((l) => {
          const isCurrent = l.key === currentKey;
          const isDone = completed.includes(lessonKey(l.module.id, l.lesson.id));
          return (
            <li key={l.key} className="relative snap-start">
              <Link
                to={lessonPath(course.id, l)}
                aria-current={isCurrent ? 'page' : undefined}
                className={cn(
                  'flex w-40 flex-col gap-2 rounded-lg border-2 bg-surface p-2 transition-transform duration-fast hover:-translate-y-0.5',
                  isCurrent ? 'border-accent shadow-hard' : 'border-ink',
                )}
              >
                <span className="relative block h-16 rounded-md bg-surface-sunken p-1">
                  <LessonThumb lessonId={l.lesson.id} quiz={l.lesson.type === 'quiz'} />
                  {isDone && (
                    <span
                      className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-success text-white"
                      aria-label={t('bench.lessons.done')}
                    >
                      <Check aria-hidden className="h-3.5 w-3.5" />
                    </span>
                  )}
                </span>
                <span className="font-mono text-xs font-bold text-ink-muted">{t('bench.lessons.number', { number: l.number })}</span>
                <span className="line-clamp-2 text-sm font-bold leading-5 text-ink">{l.lesson.title}</span>
                {isCurrent && <span className="sr-only">{t('bench.lessons.current')}</span>}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
