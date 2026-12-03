import { parse, rationalize, type MathNode } from 'mathjs';

/**
 * Deterministic checking for the Live Learning Studio. No AI and no network: every step is
 * verified with math.js on the device.
 *
 * - "solve" exercises: each line is an equation. A step is right when it has exactly the same
 *   solution as the original equation (linear equations in one variable).
 * - "simplify" exercises: each line is an expression. A step is right when it equals the
 *   original expression for every value of the variable (checked at several points).
 */
export type ExerciseKind = 'solve' | 'simplify';

export interface Exercise {
  id: string;
  kind: ExerciseKind;
  /** What the learner sees, e.g. "3x + 5 = 20". */
  prompt: string;
  variable: string;
  skill: string;
}

export const EXERCISES: Exercise[] = [
  { id: 'lin-1', kind: 'solve', prompt: '3x + 5 = 20', variable: 'x', skill: 'algebra:linear-equations' },
  { id: 'lin-2', kind: 'solve', prompt: '2(x - 3) = 10', variable: 'x', skill: 'algebra:linear-equations' },
  { id: 'lin-3', kind: 'solve', prompt: '5x - 7 = 2x + 8', variable: 'x', skill: 'algebra:linear-equations' },
  { id: 'lin-4', kind: 'solve', prompt: 'x/4 + 3 = 7', variable: 'x', skill: 'algebra:linear-equations' },
  { id: 'lin-5', kind: 'solve', prompt: '4(2x + 1) = 3(x + 8)', variable: 'x', skill: 'algebra:linear-equations' },
  { id: 'sim-1', kind: 'simplify', prompt: '4x + 3 - 2x + 7', variable: 'x', skill: 'algebra:like-terms' },
  { id: 'sim-2', kind: 'simplify', prompt: '3(x + 2) - (x - 4)', variable: 'x', skill: 'algebra:expanding-brackets' },
  { id: 'sim-3', kind: 'simplify', prompt: '2x(x + 3) - x^2', variable: 'x', skill: 'algebra:expanding-brackets' },
];

export type StepStatus = { ok: true } | { ok: false; kind: 'syntax' | 'not_equation' | 'sign_error' | 'one_side_only' | 'not_equivalent' | 'unsupported' };

export interface CheckResult {
  steps: StepStatus[];
  /** Index of the first wrong line, or -1. */
  firstError: number;
  /** All lines right and the last one is a finished answer. */
  solved: boolean;
  /** All lines right but not finished yet (e.g. not "x = 5" or not fully simplified). */
  unfinished: boolean;
  answer?: number;
}

/** Accepts handwriting-style input: "3x" → 3*x, "×" and "÷", unicode minus. */
export function normalise(line: string): string {
  return line
    .replace(/[−–]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/²/g, '^2')
    .replace(/(\d)\s*([a-z(])/gi, '$1*$2')
    .replace(/\)\s*([a-z0-9(])/gi, ')*$1')
    .trim();
}

function compile(expr: string, v: string): ((x: number) => number) | null {
  try {
    const node: MathNode = parse(normalise(expr));
    const code = node.compile();
    return (x: number) => {
      // Unknown symbols (a misread letter, "∫"…) throw here: treat as unreadable, not a crash.
      try {
        const r = code.evaluate({ [v]: x });
        return typeof r === 'number' ? r : NaN;
      } catch {
        return NaN;
      }
    };
  } catch {
    return null;
  }
}

type Linear = { kind: 'root'; x: number } | { kind: 'none' } | { kind: 'all' } | { kind: 'nonlinear' };

/** Solves lhs = rhs when it is linear in v (checked at three points). */
function solveLinear(line: string, v: string): Linear | 'syntax' | 'not_equation' {
  const parts = normalise(line).split('=');
  if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) return 'not_equation';
  const l = compile(parts[0], v);
  const r = compile(parts[1], v);
  if (!l || !r) return 'syntax';
  const f = (x: number) => l(x) - r(x);
  const f0 = f(0);
  const f1 = f(1);
  const f7 = f(7);
  if (![f0, f1, f7].every(Number.isFinite)) {
    // e.g. x/x: try other points
    const g1 = f(2);
    const g2 = f(3);
    if (!Number.isFinite(g1) || !Number.isFinite(g2)) return 'syntax';
  }
  const slope = f1 - f0;
  if (Math.abs(f0 + 7 * slope - f7) > 1e-6 * Math.max(1, Math.abs(f7))) return { kind: 'nonlinear' };
  if (Math.abs(slope) < 1e-12) return Math.abs(f0) < 1e-9 ? { kind: 'all' } : { kind: 'none' };
  return { kind: 'root', x: -f0 / slope };
}

const close = (a: number, b: number) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

/** Top-level additive terms of an expression, with their signs: "3x + 5 - y" → [3x, 5, -y]. */
function terms(expr: string): string[] {
  try {
    const out: string[] = [];
    const walk = (n: MathNode, sign: 1 | -1) => {
      const op = n as MathNode & { op?: string; fn?: string; args?: MathNode[]; content?: MathNode };
      if (op.type === 'ParenthesisNode' && op.content) return walk(op.content, sign);
      if (op.type === 'OperatorNode' && op.args?.length === 2 && (op.op === '+' || op.op === '-')) {
        walk(op.args[0], sign);
        walk(op.args[1], op.op === '-' ? (-sign as 1 | -1) : sign);
        return;
      }
      if (op.type === 'OperatorNode' && op.fn === 'unaryMinus' && op.args?.length === 1) return walk(op.args[0], -sign as 1 | -1);
      out.push(`${sign < 0 ? '-' : ''}(${n.toString()})`);
    };
    walk(parse(normalise(expr)), 1);
    return out;
  } catch {
    return [];
  }
}

/**
 * Did the learner move one term across "=" without changing its sign? For prev "L = R" with a term
 * t on the left, the slip gives "L − t = R + t", whose L−R is (L−R) − 2t. Allows the result to be
 * scaled too (moved and divided in the same step).
 */
function movedWithoutSignChange(prev: string, line: string, v: string): boolean {
  const [pl, pr] = normalise(prev).split('=');
  const [nl, nr] = normalise(line).split('=');
  const P = compile(`(${pl}) - (${pr})`, v);
  const N = compile(`(${nl}) - (${nr})`, v);
  if (!P || !N) return false;
  const xs = [0, 1, 3, 7];
  const candidates = [...terms(pl).map((t) => ({ t, s: -2 })), ...terms(pr).map((t) => ({ t, s: 2 }))];
  return candidates.some(({ t, s }) => {
    const T = compile(t, v);
    if (!T) return false;
    const wrong = xs.map((x) => P(x) + s * T(x));
    const got = xs.map((x) => N(x));
    const k = wrong.find((w) => Math.abs(w) > 1e-9);
    if (k === undefined) return false;
    const i = wrong.indexOf(k);
    const ratio = got[i] / k;
    return Math.abs(ratio) > 1e-9 && xs.every((_, j) => close(got[j], ratio * wrong[j]));
  });
}

function checkSolve(ex: Exercise, lines: string[]): CheckResult {
  const original = solveLinear(ex.prompt, ex.variable);
  if (typeof original !== 'object' || original.kind !== 'root') throw new Error(`exercise ${ex.id} is not a linear equation`);
  const target = original.x;
  let prev = ex.prompt;
  const steps: StepStatus[] = lines.map((line) => {
    const s = solveLinear(line, ex.variable);
    if (s === 'syntax' || s === 'not_equation') return { ok: false, kind: s };
    if (s.kind === 'nonlinear') return { ok: false, kind: 'unsupported' };
    if (s.kind === 'root' && close(s.x, target)) {
      prev = line;
      return { ok: true };
    }
    if (s.kind === 'root' && close(s.x, -target)) return { ok: false, kind: 'sign_error' };
    if (movedWithoutSignChange(prev, line, ex.variable)) return { ok: false, kind: 'sign_error' };
    if (s.kind === 'root' && Number.isInteger(Math.round((s.x / target) * 1e6) / 1e6) && !close(s.x, target)) return { ok: false, kind: 'one_side_only' };
    if (s.kind === 'root' && Number.isInteger(Math.round((target / s.x) * 1e6) / 1e6)) return { ok: false, kind: 'one_side_only' };
    return { ok: false, kind: 'not_equivalent' };
  });
  const firstError = steps.findIndex((s) => !s.ok);
  const last = normalise(lines[lines.length - 1] ?? '');
  const finished = new RegExp(`^${ex.variable}\\s*=\\s*-?[0-9.]+(\\/[0-9.]+)?$|^-?[0-9.]+(\\/[0-9.]+)?\\s*=\\s*${ex.variable}$`).test(last.replace(/\s+/g, ''));
  const allOk = firstError === -1 && lines.length > 0;
  return { steps, firstError, solved: allOk && finished, unfinished: allOk && !finished, answer: target };
}

function checkSimplify(ex: Exercise, lines: string[]): CheckResult {
  const orig = compile(ex.prompt, ex.variable)!;
  const points = [-3, -1, 0, 0.5, 2, 5];
  const steps: StepStatus[] = lines.map((line) => {
    if (normalise(line).includes('=')) {
      // "= 2x + 10" is allowed as a continuation
      const rhs = normalise(line).replace(/^=/, '');
      if (rhs.includes('=')) return { ok: false, kind: 'syntax' };
      line = rhs;
    }
    const f = compile(line, ex.variable);
    if (!f) return { ok: false, kind: 'syntax' };
    const same = points.every((x) => close(f(x), orig(x)));
    if (same) return { ok: true };
    const negated = points.every((x) => close(f(x), 2 * orig(0) - orig(x)) || close(f(x), -orig(x)));
    return { ok: false, kind: negated ? 'sign_error' : 'not_equivalent' };
  });
  const firstError = steps.findIndex((s) => !s.ok);
  const allOk = firstError === -1 && lines.length > 0;
  let finished = false;
  if (allOk) {
    const last = normalise(lines[lines.length - 1]).replace(/^=/, '');
    try {
      // Finished: no brackets left and no more terms than the fully expanded, collected form.
      const simplest = rationalize(normalise(ex.prompt)).toString();
      finished = !/[()]/.test(last) && termCount(last) <= termCount(simplest);
    } catch {
      finished = false;
    }
  }
  return { steps, firstError, solved: allOk && finished, unfinished: allOk && !finished };
}

/** Top-level + / - terms ("2*x + 10" → 2). */
function termCount(expr: string): number {
  let depth = 0;
  let n = 1;
  const e = expr.replace(/\s+/g, '').replace(/^[+-]/, '');
  for (let i = 0; i < e.length; i++) {
    const c = e[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if ((c === '+' || c === '-') && depth === 0 && !'*/^('.includes(e[i - 1])) n++;
  }
  return n;
}

export function checkWorking(ex: Exercise, rawLines: string[]): CheckResult {
  const lines = rawLines.map((l) => l.trim()).filter(Boolean);
  return ex.kind === 'solve' ? checkSolve(ex, lines) : checkSimplify(ex, lines);
}
