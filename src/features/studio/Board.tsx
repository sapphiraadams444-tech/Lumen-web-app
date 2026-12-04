import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { CornersIn, CornersOut, Eraser, FrameCorners, Hand, Minus, PencilSimple, Plus, Trash2, Undo } from '../../components/ui/icons';
import { cn } from '../../lib/cn';
import type { Line, Pt, Stroke } from './ink';

export type BoardTool = 'pen' | 'eraser' | 'hand';
type View = { tx: number; ty: number; s: number };
type Action = { kind: 'add'; stroke: Stroke } | { kind: 'erase'; removed: Array<{ stroke: Stroke; at: number }> } | { kind: 'clear'; removed: Stroke[] };

export interface BoardHandle {
  /** Frame all the ink on screen (after loading saved work). */
  fit(): void;
}

const BOARD = '#1F2A24';
const INK = '#F4F2ED';
const INK_W = 3.2;
const GRID = 40;
const MIN_S = 0.25;
const MAX_S = 4;
const clampS = (s: number) => Math.min(MAX_S, Math.max(MIN_S, s));

interface Props {
  /** The ink, in board coordinates and writing order. The page owns it; the board asks for it and reports changes. */
  ink: () => Stroke[];
  /** Every change to the ink. `done` is false while a stroke is still being drawn. */
  onInk: (next: Stroke[], done: boolean) => void;
  /** Lines in writing order, drawn as numbered badges so the learner sees the order that will be read. */
  lines: Line[];
  fullscreen: boolean;
  onFullscreen: (on: boolean) => void;
  className?: string;
  handle?: Ref<BoardHandle>;
}

/**
 * An endless chalkboard. One finger, mouse or pen writes; two fingers pan and pinch-zoom; with a stylus,
 * a single finger pans too (so a resting palm never writes). Wheel pans, ctrl/⌘ + wheel zooms.
 * Strokes are stored in board coordinates, so zooming never changes what is read.
 */
export function Board({ ink, onInk, lines, fullscreen, onFullscreen, className, handle }: Props) {
  const { t } = useTranslation();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ tx: 24, ty: 24, s: 1 });
  const [zoom, setZoom] = useState(1);
  const [tool, setTool] = useState<BoardTool>('pen');
  const history = useRef<Action[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number; type: string }>());
  const gesture = useRef<
    | { kind: 'draw'; id: number; stroke: Stroke }
    | { kind: 'erase'; id: number; removed: Array<{ stroke: Stroke; at: number }> }
    | { kind: 'pan'; id: number; x: number; y: number; t0: View }
    | { kind: 'pinch'; mid: Pt; dist: number; t0: View }
    | null
  >(null);
  const penSeen = useRef(false);
  const frame = useRef(0);
  const linesRef = useRef(lines);

  const paint = () => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const ratio = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) {
      c.width = Math.round(w * ratio);
      c.height = Math.round(h * ratio);
    }
    const { tx, ty, s } = view.current;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.fillStyle = BOARD;
    g.fillRect(0, 0, w, h);
    // Dot grid (a guide, not ruled rows: write anywhere).
    const step = GRID * s;
    if (step >= 14) {
      g.fillStyle = 'rgba(255,255,255,0.12)';
      const r = Math.max(1, 1.2 * Math.min(1.5, s));
      for (let x = ((tx % step) + step) % step; x < w; x += step) for (let y = ((ty % step) + step) % step; y < h; y += step) g.fillRect(x - r / 2, y - r / 2, r, r);
    }
    g.setTransform(ratio * s, 0, 0, ratio * s, ratio * tx, ratio * ty);
    // Numbered lines: the order the board will be read in.
    linesRef.current.forEach((l, i) => {
      const { minX, minY, maxX, maxY } = l.box;
      g.strokeStyle = 'rgba(255,255,255,0.10)';
      g.lineWidth = 1 / s;
      g.setLineDash([4 / s, 4 / s]);
      g.strokeRect(minX - 8, minY - 8, maxX - minX + 16, maxY - minY + 16);
      g.setLineDash([]);
      const r = 11 / s;
      const cx = minX - 8 - r - 6 / s;
      const cy = minY - 8 + r;
      g.fillStyle = '#E8B04B';
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = BOARD;
      g.font = `700 ${12 / s}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(i + 1), cx, cy + 0.5 / s);
    });
    g.strokeStyle = INK;
    g.lineWidth = INK_W;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const st of ink()) {
      g.beginPath();
      st.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      if (st.length === 1) g.lineTo(st[0].x + 0.1, st[0].y);
      g.stroke();
    }
  };
  const schedule = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(paint);
  };

  // Repaint when the reading (line badges) changes and whenever the board is resized.
  useEffect(() => {
    linesRef.current = lines;
    schedule();
  });
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ro = new ResizeObserver(() => schedule());
    ro.observe(c);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setView = (v: View) => {
    view.current = v;
    setZoom(v.s);
    schedule();
  };
  /** Zoom by `factor`, keeping the screen point (x, y) still. */
  const zoomAt = (factor: number, x: number, y: number) => {
    const { tx, ty, s } = view.current;
    const ns = clampS(s * factor);
    const wx = (x - tx) / s;
    const wy = (y - ty) / s;
    setView({ s: ns, tx: x - wx * ns, ty: y - wy * ns });
  };
  const zoomCentre = (factor: number) => {
    const c = canvas.current;
    if (c) zoomAt(factor, c.clientWidth / 2, c.clientHeight / 2);
  };
  const fit = () => {
    const c = canvas.current;
    if (!c) return;
    const all = ink().flat();
    if (!all.length) return setView({ tx: 24, ty: 24, s: 1 });
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of all) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    // Room for the line badges on the left and the toolbar at the bottom.
    const pad = 48;
    const w = c.clientWidth - pad * 2;
    const h = c.clientHeight - pad * 2 - 56;
    const s = clampS(Math.min(1.5, w / Math.max(1, maxX - minX), h / Math.max(1, maxY - minY)));
    setView({ s, tx: pad + (w - (maxX - minX) * s) / 2 - minX * s, ty: pad + (h - (maxY - minY) * s) / 2 - minY * s });
  };

  const record = (a: Action) => {
    history.current.push(a);
    if (history.current.length > 200) history.current.shift();
    setCanUndo(true);
  };
  const put = (next: Stroke[], done = true) => {
    onInk(next, done);
    schedule();
  };
  const undo = () => {
    const a = history.current.pop();
    setCanUndo(history.current.length > 0);
    if (!a) return;
    if (a.kind === 'add') put(ink().filter((s) => s !== a.stroke));
    else if (a.kind === 'clear') put([...a.removed]);
    else {
      const next = [...ink()];
      for (const { stroke, at } of [...a.removed].reverse()) next.splice(Math.min(at, next.length), 0, stroke);
      put(next);
    }
  };
  const clear = () => {
    if (!ink().length) return;
    record({ kind: 'clear', removed: ink() });
    put([]);
  };
  useImperativeHandle(handle, () => ({ fit }));
  // Opening the board on saved work: frame it.
  useEffect(() => {
    const id = requestAnimationFrame(() => ink().length && fit());
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wheel: pan; ctrl/⌘ (and trackpad pinch) zooms. Needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006), e.clientX - r.left, e.clientY - r.top);
      else setView({ ...view.current, tx: view.current.tx - e.deltaX, ty: view.current.ty - e.deltaY });
    };
    c.addEventListener('wheel', wheel, { passive: false });
    return () => c.removeEventListener('wheel', wheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toWorld = (p: Pt): Pt => {
    const { tx, ty, s } = view.current;
    return { x: Math.round(((p.x - tx) / s) * 10) / 10, y: Math.round(((p.y - ty) / s) * 10) / 10 };
  };
  const eraseAt = (w: Pt, removed: Array<{ stroke: Stroke; at: number }>) => {
    const r = 14 / view.current.s;
    const hit = (st: Stroke) => st.some((q) => Math.hypot(q.x - w.x, q.y - w.y) < r);
    let any = false;
    const kept: Stroke[] = [];
    ink().forEach((st, i) => {
      if (hit(st)) {
        removed.push({ stroke: st, at: i });
        any = true;
      } else kept.push(st);
    });
    if (any) {
      put(kept);
    }
  };
  const pinchState = () => {
    const [a, b] = [...pointers.current.values()];
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  /** Ends whatever a pointer was doing; a stroke cut short by a second finger is dropped, not kept. */
  const endGesture = (keep: boolean) => {
    const gs = gesture.current;
    gesture.current = null;
    if (!gs) return;
    if (gs.kind === 'draw') {
      if (keep) {
        record({ kind: 'add', stroke: gs.stroke });
        put(ink());
      } else {
        put(ink().filter((s) => s !== gs.stroke));
      }
    } else if (gs.kind === 'erase' && gs.removed.length) record({ kind: 'erase', removed: gs.removed });
  };

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer is already gone */
    }
    if (e.pointerType === 'pen') penSeen.current = true;
    const p = local(e);
    pointers.current.set(e.pointerId, { ...p, type: e.pointerType });
    if (pointers.current.size === 2) {
      // Second finger: switch to pan and zoom, and drop the stroke the first finger had begun.
      const gs = gesture.current;
      if (gs?.kind === 'draw') endGesture(gs.stroke.length > 12 && e.pointerType !== 'touch');
      else endGesture(true);
      gesture.current = { kind: 'pinch', ...pinchState(), t0: { ...view.current } };
      return;
    }
    if (pointers.current.size > 2) return;
    const pans = tool === 'hand' || e.button === 1 || (e.pointerType === 'touch' && penSeen.current);
    if (pans) return void (gesture.current = { kind: 'pan', id: e.pointerId, ...p, t0: { ...view.current } });
    if (tool === 'eraser') {
      gesture.current = { kind: 'erase', id: e.pointerId, removed: [] };
      return eraseAt(toWorld(p), gesture.current.removed);
    }
    const stroke: Stroke = [toWorld(p)];
    put([...ink(), stroke], false);
    gesture.current = { kind: 'draw', id: e.pointerId, stroke };
    schedule();
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    const p = local(e);
    pointers.current.set(e.pointerId, { ...p, type: e.pointerType });
    const gs = gesture.current;
    if (!gs) return;
    if (gs.kind === 'pinch') {
      if (pointers.current.size < 2) return;
      const { mid, dist } = pinchState();
      const s = clampS(gs.t0.s * (dist / gs.dist));
      const wx = (gs.mid.x - gs.t0.tx) / gs.t0.s;
      const wy = (gs.mid.y - gs.t0.ty) / gs.t0.s;
      return setView({ s, tx: mid.x - wx * s, ty: mid.y - wy * s });
    }
    if (gs.id !== e.pointerId) return;
    if (gs.kind === 'pan') return setView({ ...gs.t0, tx: gs.t0.tx + p.x - gs.x, ty: gs.t0.ty + p.y - gs.y });
    if (gs.kind === 'erase') return eraseAt(toWorld(p), gs.removed);
    // Coalesced events give smooth curves on fast strokes.
    const native = e.nativeEvent;
    const events = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    for (const ev of events.length ? events : [native]) gs.stroke.push(toWorld(local(ev)));
    schedule();
  };
  const up = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const gs = gesture.current;
    if (gs?.kind === 'pinch') {
      // Lifting one of two fingers ends the pinch; the remaining finger does nothing until lifted.
      if (pointers.current.size === 0) gesture.current = null;
      return;
    }
    if (gs && gs.id === e.pointerId) endGesture(e.type !== 'pointercancel');
  };

  // Ctrl/⌘+Z undoes while the board fills the screen.
  useEffect(() => {
    if (!fullscreen) return;
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const toolBtn = 'flex h-10 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-40';
  const idle = 'text-white/85 hover:bg-white/10';
  const on = 'bg-white text-[#1F2A24]';
  const tools: Array<{ id: BoardTool; icon: typeof PencilSimple; label: string }> = [
    { id: 'pen', icon: PencilSimple, label: t('studio.pen') },
    { id: 'eraser', icon: Eraser, label: t('studio.eraser') },
    { id: 'hand', icon: Hand, label: t('studio.board.hand') },
  ];

  return (
    <div ref={wrap} className={cn('relative overflow-hidden rounded-lg', className)} style={{ background: BOARD }}>
      <canvas
        ref={canvas}
        aria-label={t('studio.boardLabel')}
        className="absolute inset-0 block h-full w-full touch-none select-none"
        style={{ cursor: tool === 'hand' ? 'grab' : tool === 'eraser' ? 'cell' : 'crosshair' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex px-2">
        <div
          role="toolbar"
          aria-label={t('studio.tools')}
          className="pointer-events-auto mx-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full bg-black/55 p-1 shadow-lg backdrop-blur [scrollbar-width:none]"
        >
          {tools.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              className={cn(toolBtn, tool === id ? on : idle, id === 'hand' && 'hidden sm:flex')}
              aria-pressed={tool === id}
              aria-label={label}
              title={label}
              onClick={() => setTool(id)}
            >
              <Icon aria-hidden className="h-5 w-5" />
            </button>
          ))}
          <span aria-hidden className="mx-1 hidden h-6 w-px shrink-0 bg-white/20 sm:block" />
          <button type="button" className={cn(toolBtn, idle)} disabled={!canUndo} aria-label={t('studio.board.undo')} title={t('studio.board.undo')} onClick={undo}>
            <Undo aria-hidden className="h-5 w-5" />
          </button>
          <button
            type="button"
            className={cn(toolBtn, idle, 'hidden sm:flex')}
            aria-label={t('studio.board.zoomOut')}
            title={t('studio.board.zoomOut')}
            onClick={() => zoomCentre(1 / 1.25)}
          >
            <Minus aria-hidden className="h-5 w-5" />
          </button>
          <button
            type="button"
            className="hidden h-10 min-w-12 shrink-0 rounded-full px-1 sm:block sm:h-11 sm:min-w-14 text-sm font-bold tabular-nums text-white/85 hover:bg-white/10"
            aria-label={t('studio.board.resetZoom')}
            title={t('studio.board.resetZoom')}
            onClick={() => zoomCentre(1 / view.current.s)}
          >
            {t('studio.board.zoomLevel', { pct: Math.round(zoom * 100) })}
          </button>
          <button
            type="button"
            className={cn(toolBtn, idle, 'hidden sm:flex')}
            aria-label={t('studio.board.zoomIn')}
            title={t('studio.board.zoomIn')}
            onClick={() => zoomCentre(1.25)}
          >
            <Plus aria-hidden className="h-5 w-5" />
          </button>
          <button type="button" className={cn(toolBtn, idle)} aria-label={t('studio.board.fit')} title={t('studio.board.fit')} onClick={fit}>
            <FrameCorners aria-hidden className="h-5 w-5" />
          </button>
          <span aria-hidden className="mx-1 hidden h-6 w-px shrink-0 bg-white/20 sm:block" />
          <button type="button" className={cn(toolBtn, idle)} aria-label={t('studio.clear')} title={t('studio.clear')} onClick={clear}>
            <Trash2 aria-hidden className="h-5 w-5" />
          </button>
          <button
            type="button"
            className={cn(toolBtn, idle)}
            aria-label={fullscreen ? t('studio.board.exitFullscreen') : t('studio.board.fullscreen')}
            title={fullscreen ? t('studio.board.exitFullscreen') : t('studio.board.fullscreen')}
            onClick={() => onFullscreen(!fullscreen)}
          >
            {fullscreen ? <CornersIn aria-hidden className="h-5 w-5" /> : <CornersOut aria-hidden className="h-5 w-5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
