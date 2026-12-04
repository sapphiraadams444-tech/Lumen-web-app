/**
 * On-device handwriting recognition for the Studio chalkboard: digits, x and + − = / ( ).
 * Runs as the learner writes, fully offline, with no model download.
 *  1. Strokes are assigned to a board row by their vertical centre.
 *  2. Overlapping strokes in a row form one symbol (so "=", "+", "x" and a two-stroke "4" stay together).
 *  3. Straight-line symbols (− = + / 1) are decided by geometry; the rest by the $P point-cloud
 *     recogniser (Vatavu, Anthony & Wobbrock, 2012) against built-in templates.
 * It reads simple linear working well; crossed-out or fraction-style writing is left to the AI on Submit.
 */

export interface Pt {
  x: number;
  y: number;
}
export type Stroke = Pt[];

export interface ReadSymbol {
  char: string;
  /** 0–1: how sure the recogniser is. */
  confidence: number;
}

export interface ReadRow {
  text: string;
  symbols: ReadSymbol[];
  /** Any symbol below the confidence threshold. */
  unsure: boolean;
}

const N = 32;
const UNSURE = 0.45;

// ---------- $P recogniser ----------

interface CloudPt extends Pt {
  id: number;
}

function pathLength(pts: CloudPt[]) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) if (pts[i].id === pts[i - 1].id) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return d;
}

function resample(input: CloudPt[], n: number): CloudPt[] {
  const pts = input.map((p) => ({ ...p }));
  const I = pathLength(pts) / (n - 1);
  if (!I) return Array.from({ length: n }, () => ({ ...pts[0] }));
  let D = 0;
  const out: CloudPt[] = [{ ...pts[0] }];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].id !== pts[i - 1].id) continue;
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (D + d >= I && d > 0) {
      const t = (I - D) / d;
      const q = { x: pts[i - 1].x + t * (pts[i].x - pts[i - 1].x), y: pts[i - 1].y + t * (pts[i].y - pts[i - 1].y), id: pts[i].id };
      out.push(q);
      pts.splice(i, 0, q);
      D = 0;
    } else D += d;
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  return out.slice(0, n);
}

function normalise(strokes: Stroke[]): CloudPt[] {
  const flat: CloudPt[] = strokes.flatMap((s, id) => s.map((p) => ({ x: p.x, y: p.y, id })));
  let pts = resample(flat, N);
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const size = Math.max(maxX - minX, maxY - minY) || 1;
  pts = pts.map((p) => ({ x: (p.x - minX) / size, y: (p.y - minY) / size, id: p.id }));
  const cx = pts.reduce((s, p) => s + p.x, 0) / N;
  const cy = pts.reduce((s, p) => s + p.y, 0) / N;
  return pts.map((p) => ({ x: p.x - cx, y: p.y - cy, id: p.id }));
}

function cloudDistance(a: CloudPt[], b: CloudPt[], start: number) {
  const matched = new Array<boolean>(N).fill(false);
  let sum = 0;
  let i = start;
  do {
    let min = Infinity;
    let index = 0;
    for (let j = 0; j < N; j++) {
      if (matched[j]) continue;
      const d = Math.hypot(a[i].x - b[j].x, a[i].y - b[j].y);
      if (d < min) {
        min = d;
        index = j;
      }
    }
    matched[index] = true;
    const weight = 1 - ((i - start + N) % N) / N;
    sum += weight * min;
    i = (i + 1) % N;
  } while (i !== start);
  return sum;
}

function greedyMatch(a: CloudPt[], b: CloudPt[]) {
  const step = Math.floor(Math.sqrt(N));
  let min = Infinity;
  for (let i = 0; i < N; i += step) min = Math.min(min, cloudDistance(a, b, i), cloudDistance(b, a, i));
  return min;
}

// ---------- templates (drawn in a 0–100 box, y down) ----------

const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 16): Stroke =>
  Array.from({ length: steps + 1 }, (_, k) => {
    const a = ((from + ((to - from) * k) / steps) * Math.PI) / 180;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
  });
const line = (...xy: number[]): Stroke => Array.from({ length: xy.length / 2 }, (_, k) => ({ x: xy[2 * k], y: xy[2 * k + 1] }));

const TEMPLATES: Array<{ char: string; strokes: Stroke[] }> = [
  { char: '0', strokes: [arc(50, 50, 30, 48, -90, 270)] },
  { char: '0', strokes: [arc(50, 50, 38, 48, -100, 250)] },
  { char: '1', strokes: [line(30, 20, 52, 0, 52, 100)] },
  { char: '1', strokes: [line(50, 0, 48, 100)] },
  { char: '2', strokes: [[...arc(50, 28, 32, 26, 200, 360), ...line(80, 35, 15, 100, 88, 100)]] },
  { char: '2', strokes: [[...arc(50, 30, 32, 28, 190, 380), ...line(75, 55, 15, 98, 85, 95)]] },
  { char: '3', strokes: [[...arc(48, 26, 32, 25, 210, 450), ...arc(48, 74, 36, 26, 270, 520)]] },
  { char: '3', strokes: [[...line(15, 2, 80, 2, 45, 42), ...arc(48, 70, 34, 28, 280, 500)]] },
  { char: '4', strokes: [line(62, 0, 10, 66, 92, 66), line(66, 30, 66, 100)] },
  { char: '4', strokes: [line(30, 0, 15, 58, 85, 58), line(66, 10, 66, 100)] },
  { char: '5', strokes: [[...line(82, 2, 28, 2, 22, 46), ...arc(48, 70, 36, 28, 230, 500)]] },
  { char: '5', strokes: [[...line(28, 2, 22, 46), ...arc(48, 70, 36, 28, 230, 500)], line(28, 2, 85, 2)] },
  { char: '6', strokes: [[...arc(65, 45, 45, 45, 250, 180), ...arc(50, 72, 30, 27, 180, 540)]] },
  { char: '7', strokes: [line(10, 2, 90, 2, 38, 100)] },
  { char: '7', strokes: [line(10, 2, 90, 2, 38, 100), line(35, 50, 75, 50)] },
  { char: '8', strokes: [[...arc(50, 26, 26, 24, 90, -270), ...arc(50, 74, 32, 26, -90, 270)]] },
  { char: '9', strokes: [[...arc(48, 30, 30, 28, 0, 380), ...line(78, 30, 72, 100)]] },
  { char: '9', strokes: [arc(45, 28, 28, 26, 0, 360), line(74, 10, 72, 100)] },
  { char: 'x', strokes: [line(0, 0, 100, 100), line(100, 0, 0, 100)] },
  { char: 'x', strokes: [arc(0, 50, 50, 50, -80, 80), arc(100, 50, 50, 50, 100, 260)] },
  { char: 'x', strokes: [[...arc(0, 50, 50, 50, -80, 80)], [...arc(100, 50, 50, 50, 260, 100)]] },
  { char: '(', strokes: [arc(100, 50, 60, 55, 240, 120)] },
  { char: ')', strokes: [arc(0, 50, 60, 55, -60, 60)] },
];

let compiled: Array<{ char: string; cloud: CloudPt[] }> | null = null;
const templates = () => (compiled ??= TEMPLATES.map((t) => ({ char: t.char, cloud: normalise(t.strokes) })));

// ---------- geometry ----------

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}
const box = (pts: Pt[]): Box => ({
  minX: Math.min(...pts.map((p) => p.x)),
  maxX: Math.max(...pts.map((p) => p.x)),
  minY: Math.min(...pts.map((p) => p.y)),
  maxY: Math.max(...pts.map((p) => p.y)),
});
const len = (s: Stroke) => s.reduce((d, p, i) => (i ? d + Math.hypot(p.x - s[i - 1].x, p.y - s[i - 1].y) : 0), 0);
/** Endpoint distance over path length: 1 for a perfectly straight stroke. */
const straightness = (s: Stroke) => {
  const l = len(s);
  return l ? Math.hypot(s[s.length - 1].x - s[0].x, s[s.length - 1].y - s[0].y) / l : 0;
};
type Dir = 'h' | 'v' | 'up' | 'down';
function direction(s: Stroke): Dir {
  const dx = s[s.length - 1].x - s[0].x;
  const dy = s[s.length - 1].y - s[0].y;
  const a = Math.abs(Math.atan2(dy, dx) * (180 / Math.PI));
  const ang = a > 90 ? 180 - a : a; // 0 = horizontal, 90 = vertical
  if (ang < 25) return 'h';
  if (ang > 65) return 'v';
  // Rising to the right (y decreases as x increases) is "/".
  return dx >= 0 === dy <= 0 ? 'up' : 'down';
}

function classify(strokes: Stroke[], rowHeight: number): ReadSymbol {
  const all = strokes.flat();
  const b = box(all);
  const straight = strokes.every((s) => straightness(s) > 0.9);
  if (straight) {
    const dirs = strokes.map(direction);
    const tall = b.maxY - b.minY;
    if (strokes.length === 1) {
      if (dirs[0] === 'h') return { char: '-', confidence: 0.95 };
      if (dirs[0] === 'v') return { char: '1', confidence: tall > rowHeight * 0.35 ? 0.9 : 0.6 };
      if (dirs[0] === 'up') return { char: '/', confidence: 0.85 };
    }
    if (strokes.length === 2) {
      if (dirs[0] === 'h' && dirs[1] === 'h') return { char: '=', confidence: 0.95 };
      if (dirs.includes('h') && dirs.includes('v')) return { char: '+', confidence: 0.95 };
      if (dirs.includes('up') && dirs.includes('down')) return { char: 'x', confidence: 0.9 };
    }
  }
  const cloud = normalise(strokes);
  let best = { char: '?', d: Infinity };
  for (const t of templates()) {
    const d = greedyMatch(cloud, t.cloud);
    if (d < best.d) best = { char: t.char, d };
  }
  // $P scores: ~0.5–2 for good matches on unit-size clouds, rising quickly for poor ones.
  const confidence = Math.max(0, Math.min(1, 1 - (best.d - 1) / 4));
  return { char: best.char, confidence };
}

const tiny = (s: Stroke) => {
  if (s.length < 2 && len(s) < 3) return true; // dots and taps
  const b = box(s);
  return Math.max(b.maxX - b.minX, b.maxY - b.minY) < 4;
};

/** Reads every row of a ruled board. Rows with no ink come back as "". */
export function readBoard(strokes: Stroke[], rows: number, rowHeight: number): ReadRow[] {
  const byRow: Stroke[][] = Array.from({ length: rows }, () => []);
  for (const s of strokes) {
    if (tiny(s)) continue;
    const b = box(s);
    const row = Math.min(rows - 1, Math.max(0, Math.floor((b.minY + b.maxY) / 2 / rowHeight)));
    byRow[row].push(s);
  }
  return byRow.map((rowStrokes) => readLine(rowStrokes, rowHeight));
}

export interface Line {
  strokes: Stroke[];
  box: Box;
  /** Index of the line's first stroke on the board: lines are in the order they were started. */
  first: number;
}

/**
 * Free-form board: groups strokes into lines of working, wherever they were written. A stroke joins
 * a line when it overlaps it vertically (with some slack, so the parts of "=", fractions and powers
 * join) and sits near it horizontally. Lines come back in writing order (when each was started), so
 * a learner can write anywhere, in columns or several problems on one sheet, and keep their sequence.
 */
export function groupLines(strokes: Stroke[]): Line[] {
  const lines: Line[] = [];
  const join = (l: Line, b: Box) => {
    const h = Math.max(l.box.maxY - l.box.minY, b.maxY - b.minY, 16);
    const slack = h * 0.6;
    const vertical = b.minY <= l.box.maxY + slack && b.maxY >= l.box.minY - slack;
    const cy = (b.minY + b.maxY) / 2;
    const centred = cy >= l.box.minY - slack && cy <= l.box.maxY + slack;
    const gap = Math.max(h * 3, 60);
    const horizontal = b.minX <= l.box.maxX + gap && b.maxX >= l.box.minX - gap;
    return vertical && centred && horizontal;
  };
  strokes.forEach((s, i) => {
    if (tiny(s)) return;
    const b = box(s);
    // The most recent matching line wins (learners usually continue what they just wrote).
    let target: Line | undefined;
    for (let k = lines.length - 1; k >= 0; k--)
      if (join(lines[k], b)) {
        target = lines[k];
        break;
      }
    if (!target) return void lines.push({ strokes: [s], box: b, first: i });
    target.strokes.push(s);
    target.box = {
      minX: Math.min(target.box.minX, b.minX),
      maxX: Math.max(target.box.maxX, b.maxX),
      minY: Math.min(target.box.minY, b.minY),
      maxY: Math.max(target.box.maxY, b.maxY),
    };
  });
  // A stroke that bridged two lines (a long fraction bar, an integral sign) can make them overlap: merge those.
  for (let changed = true; changed;) {
    changed = false;
    for (let a = 0; a < lines.length && !changed; a++)
      for (let z = a + 1; z < lines.length && !changed; z++) {
        const A = lines[a].box;
        const Z = lines[z].box;
        const overlapY = Math.min(A.maxY, Z.maxY) - Math.max(A.minY, Z.minY);
        const overlapX = Math.min(A.maxX, Z.maxX) - Math.max(A.minX, Z.minX);
        if (overlapY > 0.5 * Math.min(A.maxY - A.minY, Z.maxY - Z.minY) && overlapX > -40) {
          lines[a] = {
            strokes: [...lines[a].strokes, ...lines[z].strokes],
            box: { minX: Math.min(A.minX, Z.minX), maxX: Math.max(A.maxX, Z.maxX), minY: Math.min(A.minY, Z.minY), maxY: Math.max(A.maxY, Z.maxY) },
            first: Math.min(lines[a].first, lines[z].first),
          };
          lines.splice(z, 1);
          changed = true;
        }
      }
  }
  return lines.sort((a, z) => a.first - z.first);
}

/** Reads one line of working with the quick on-device recogniser. */
export function readLine(lineStrokes: Stroke[], rowHeight: number): ReadRow {
  {
    if (!lineStrokes.length) return { text: '', symbols: [], unsure: false };
    const sorted = lineStrokes.map((s) => ({ s, b: box(s) })).sort((a, z) => a.b.minX - z.b.minX);
    const groups: Array<{ strokes: Stroke[]; b: Box }> = [];
    for (const { s, b } of sorted) {
      const g = groups[groups.length - 1];
      if (g) {
        // Pad by 3px so a perfectly vertical stroke (zero width) can still join, as in "+".
        const overlap = Math.min(g.b.maxX, b.maxX) - Math.max(g.b.minX, b.minX) + 6;
        const narrow = Math.min(g.b.maxX - g.b.minX, b.maxX - b.minX) + 6;
        if (overlap > narrow * 0.3) {
          g.strokes.push(s);
          g.b = { minX: Math.min(g.b.minX, b.minX), maxX: Math.max(g.b.maxX, b.maxX), minY: Math.min(g.b.minY, b.minY), maxY: Math.max(g.b.maxY, b.maxY) };
          continue;
        }
      }
      groups.push({ strokes: [s], b });
    }
    const symbols = groups.map((g) => classify(g.strokes, rowHeight));
    return { text: symbols.map((s) => s.char).join(''), symbols, unsure: symbols.some((s) => s.confidence < UNSURE || s.char === '?') };
  }
}
