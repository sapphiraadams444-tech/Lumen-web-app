/**
 * Turns the LaTeX the handwriting model writes (e.g. "\frac { 3 x } { 2 } = 6") into the plain
 * maths the board shows and the step checker reads ("(3x)/2=6"). Unknown commands pass through
 * without their backslash, so the checker reports a syntax error and Submit can ask the AI.
 */

const SYMBOLS: Record<string, string> = {
  times: '×',
  cdot: '·',
  div: '÷',
  pm: '±',
  mp: '∓',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  neq: '≠',
  ne: '≠',
  approx: '≈',
  infty: '∞',
  pi: 'π',
  theta: 'θ',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  lambda: 'λ',
  mu: 'μ',
  sigma: 'σ',
  phi: 'φ',
  omega: 'ω',
  int: '∫',
  iint: '∬',
  oint: '∮',
  sum: 'Σ',
  prod: 'Π',
  partial: '∂',
  nabla: '∇',
  to: '→',
  rightarrow: '→',
  Rightarrow: '⇒',
  leftrightarrow: '↔',
  Leftrightarrow: '⇔',
  prime: '′',
  circ: '°',
  degree: '°',
  angle: '∠',
  perp: '⊥',
  parallel: '∥',
  in: '∈',
  cup: '∪',
  cap: '∩',
  therefore: '∴',
  '{': '{',
  '}': '}',
  '%': '%',
  '&': '',
  '\\': ' ',
};
const WORDS = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'ln', 'log', 'exp', 'lim', 'max', 'min', 'det']);
const DROP = new Set([
  'left',
  'right',
  'big',
  'Big',
  'bigg',
  'Bigg',
  'bigl',
  'bigr',
  'Bigl',
  'Bigr',
  'displaystyle',
  'textstyle',
  'limits',
  'nolimits',
  ',',
  ';',
  ':',
  '!',
  ' ',
  'quad',
  'qquad',
]);
const WRAPPERS = new Set([
  'mathrm',
  'mathbf',
  'mathit',
  'mathsf',
  'boldsymbol',
  'bf',
  'rm',
  'it',
  'operatorname',
  'text',
  'mbox',
  'textrm',
  'mathbb',
  'mathcal',
  'overline',
  'underline',
  'vec',
  'hat',
  'bar',
  'dot',
  'ddot',
  'tilde',
  'widehat',
  'widetilde',
]);

/** Wrap in brackets unless it is a single number, letter or bracketed group. */
const atom = (s: string) => (/^([0-9.]+|[A-Za-zα-ωΑ-Ω∞π]|\(.*\))$/.test(s) && balanced(s) ? s : `(${s})`);
function balanced(s: string): boolean {
  if (!s.startsWith('(')) return true;
  let d = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') d++;
    else if (s[i] === ')') d--;
    if (d === 0 && i < s.length - 1) return false;
  }
  return true;
}

export function latexToText(src: string): string {
  let i = 0;
  const s = src;

  const skipSpace = () => {
    while (s[i] === ' ') i++;
  };
  /** One argument: a {group}, a \command, or a single character. */
  const arg = (): string => {
    skipSpace();
    if (s[i] === '{') {
      i++;
      return seq('}');
    }
    return item() ?? '';
  };
  const item = (): string | null => {
    const c = s[i];
    if (c === undefined) return null;
    if (c === ' ') {
      i++;
      return '';
    }
    if (c === '{') {
      i++;
      return seq('}');
    }
    if (c === '^' || c === '_') {
      i++;
      const a = arg();
      return c === '^' ? `^${atom(a)}` : `_${atom(a)}`;
    }
    if (c !== '\\') {
      i++;
      return c;
    }
    i++;
    let name = '';
    if (/[A-Za-z]/.test(s[i] ?? '')) while (/[A-Za-z]/.test(s[i] ?? '')) name += s[i++];
    else name = s[i++] ?? '';
    if (DROP.has(name)) return '';
    if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
      const a = arg();
      const b = arg();
      return `${atom(a)}/${atom(b)}`;
    }
    if (name === 'sqrt') {
      skipSpace();
      let n = '';
      if (s[i] === '[') {
        i++;
        n = seq(']');
      }
      const a = arg();
      return n ? `${atom(n)}√${atom(a)}` : `√${atom(a)}`;
    }
    if (WRAPPERS.has(name)) return arg();
    if (name in SYMBOLS) return SYMBOLS[name];
    if (WORDS.has(name)) return name;
    // Any other command with a {group} (textsc{x}, mathfrak{g}…) is formatting: keep what is inside.
    skipSpace();
    if (s[i] === '{') return arg();
    return name;
  };
  const seq = (end: string): string => {
    let out = '';
    while (i < s.length && s[i] !== end) {
      const part = item();
      if (part === null) break;
      out += part;
    }
    if (s[i] === end) i++;
    return out;
  };

  return seq('\u0000').replace(/\s+/g, '').trim();
}
