/**
 * A small interpreter for the subset of Arduino C++ used in Lumen's lessons. Runs entirely
 * on the device (no network), so sketches can be tried offline.
 *
 * Supported: global/local variables (int, long, float, double, bool, byte, char, unsigned,
 * const), functions with parameters and return values, if/else, for, while, do/while,
 * break/continue, the usual operators, Serial, digital/analog I/O, timing, map/constrain,
 * tone/noTone, pulseIn, Servo and LiquidCrystal_I2C. Not supported (reported clearly):
 * arrays, pointers, structs/classes, String objects, interrupts.
 *
 * Execution is a generator: delay() yields virtual time, so the board runs in real time
 * without blocking the page, and a sketch with an endless loop cannot freeze the tab.
 */

export class SketchError extends Error {
  constructor(
    message: string,
    public line: number,
  ) {
    super(message);
  }
}

/* ───────── Tokens ───────── */

type TokKind = 'num' | 'str' | 'char' | 'id' | 'op' | 'eof';
interface Tok {
  k: TokKind;
  v: string;
  line: number;
  float?: boolean;
}

const OPS = ['<<=', '>>=', '&&', '||', '==', '!=', '<=', '>=', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '::', '->'];

function tokenize(src: string): { toks: Tok[]; includes: string[] } {
  const toks: Tok[] = [];
  const includes: string[] = [];
  let i = 0;
  let line = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') {
      line++;
      i++;
      continue;
    }
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }
    if (c === '#') {
      let j = i;
      while (j < src.length && src[j] !== '\n') j++;
      const directive = src.slice(i, j);
      const m = /#\s*include\s*[<"]([^>"]+)[>"]/.exec(directive);
      if (m) includes.push(m[1]);
      else if (!/^#\s*define\b/.test(directive)) throw new SketchError(`Unsupported directive: ${directive.trim()}`, line);
      else throw new SketchError('#define is not supported in the simulator: use a const variable instead.', line);
      i = j;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      let j = i;
      if (c === '0' && /[xX]/.test(src[i + 1] ?? '')) {
        j += 2;
        while (/[0-9a-fA-F]/.test(src[j] ?? '')) j++;
        toks.push({ k: 'num', v: String(parseInt(src.slice(i + 2, j), 16)), line });
      } else {
        while (/[0-9.]/.test(src[j] ?? '')) j++;
        if (/[eE]/.test(src[j] ?? '')) {
          j++;
          if (/[+-]/.test(src[j] ?? '')) j++;
          while (/[0-9]/.test(src[j] ?? '')) j++;
        }
        const text = src.slice(i, j);
        toks.push({ k: 'num', v: text, line, float: /[.eE]/.test(text) });
      }
      while (/[uUlLfF]/.test(src[j] ?? '')) j++; // 10UL, 1.5f
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (/[A-Za-z0-9_]/.test(src[j] ?? '')) j++;
      toks.push({ k: 'id', v: src.slice(i, j), line });
      i = j;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      let s = '';
      while (j < src.length && src[j] !== '"') {
        if (src[j] === '\\') {
          const e = src[j + 1];
          s += e === 'n' ? '\n' : e === 't' ? '\t' : e;
          j += 2;
        } else s += src[j++];
      }
      toks.push({ k: 'str', v: s, line });
      i = j + 1;
      continue;
    }
    if (c === "'") {
      const ch = src[i + 1] === '\\' ? (src[i + 2] === 'n' ? '\n' : src[i + 2]) : src[i + 1];
      const end = src.indexOf("'", i + 2);
      toks.push({ k: 'char', v: String(ch.charCodeAt(0)), line });
      i = end + 1;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) {
      toks.push({ k: 'op', v: op, line });
      i += op.length;
      continue;
    }
    if ('+-*/%<>=!&|^~?:;,(){}[].'.includes(c)) {
      toks.push({ k: 'op', v: c, line });
      i++;
      continue;
    }
    throw new SketchError(`Unexpected character "${c}"`, line);
  }
  toks.push({ k: 'eof', v: '', line });
  return { toks, includes };
}

/* ───────── AST ───────── */

type Expr =
  | { t: 'num'; v: number; float: boolean; line: number }
  | { t: 'str'; v: string; line: number }
  | { t: 'var'; name: string; line: number }
  | { t: 'un'; op: string; e: Expr; line: number }
  | { t: 'bin'; op: string; a: Expr; b: Expr; line: number }
  | { t: 'assign'; op: string; target: string; e: Expr; line: number }
  | { t: 'incdec'; op: '++' | '--'; prefix: boolean; target: string; line: number }
  | { t: 'tern'; c: Expr; a: Expr; b: Expr; line: number }
  | { t: 'call'; name: string; args: Expr[]; line: number }
  | { t: 'method'; obj: string; name: string; args: Expr[]; line: number }
  | { t: 'cast'; type: string; e: Expr; line: number };

type Stmt =
  | { t: 'decl'; type: string; vars: Array<{ name: string; init?: Expr; ctorArgs?: Expr[] }>; line: number }
  | { t: 'expr'; e: Expr; line: number }
  | { t: 'block'; body: Stmt[]; line: number }
  | { t: 'if'; c: Expr; a: Stmt; b?: Stmt; line: number }
  | { t: 'while'; c: Expr; body: Stmt; line: number }
  | { t: 'do'; c: Expr; body: Stmt; line: number }
  | { t: 'for'; init?: Stmt; c?: Expr; step?: Expr; body: Stmt; line: number }
  | { t: 'return'; e?: Expr; line: number }
  | { t: 'break'; line: number }
  | { t: 'continue'; line: number }
  | { t: 'empty'; line: number };

interface Func {
  name: string;
  ret: string;
  params: Array<{ type: string; name: string }>;
  body: Stmt;
}

const NUM_TYPES = new Set(['int', 'long', 'short', 'float', 'double', 'bool', 'boolean', 'byte', 'char', 'word', 'void', 'uint8_t', 'int16_t', 'uint16_t', 'int32_t', 'uint32_t', 'size_t']);
const OBJ_TYPES = new Set(['Servo', 'LiquidCrystal_I2C']);
const MODIFIERS = new Set(['const', 'unsigned', 'signed', 'static', 'volatile']);

class Parser {
  private p = 0;
  constructor(private toks: Tok[]) {}

  private peek(o = 0) {
    return this.toks[this.p + o];
  }
  private next() {
    return this.toks[this.p++];
  }
  private is(v: string, o = 0) {
    const t = this.peek(o);
    return (t.k === 'op' || t.k === 'id') && t.v === v;
  }
  private eat(v: string) {
    const t = this.next();
    if (t.v !== v || (t.k !== 'op' && t.k !== 'id')) throw new SketchError(`Expected "${v}" but found "${t.v || 'end of sketch'}"`, t.line);
    return t;
  }
  private ident() {
    const t = this.next();
    if (t.k !== 'id') throw new SketchError(`Expected a name but found "${t.v || 'end of sketch'}"`, t.line);
    return t.v;
  }

  /** Reads a type like "unsigned long" or "const int"; returns null if none here. */
  private type(): string | null {
    const start = this.p;
    let base = '';
    while (this.peek().k === 'id' && MODIFIERS.has(this.peek().v)) {
      if (this.peek().v === 'unsigned' && !NUM_TYPES.has(this.peek(1).v)) base = 'long';
      this.next();
    }
    const t = this.peek();
    if (t.k === 'id' && (NUM_TYPES.has(t.v) || OBJ_TYPES.has(t.v))) {
      this.next();
      if (t.v === 'long' && this.is('long')) this.next();
      return t.v;
    }
    if (t.k === 'id' && t.v === 'String') throw new SketchError('String objects are not supported in the simulator: print text directly.', t.line);
    if (base) return base;
    this.p = start;
    return null;
  }

  program(): { globals: Stmt[]; funcs: Map<string, Func> } {
    const globals: Stmt[] = [];
    const funcs = new Map<string, Func>();
    while (this.peek().k !== 'eof') {
      const line = this.peek().line;
      const type = this.type();
      if (!type) throw new SketchError(`Expected a declaration but found "${this.peek().v}"`, line);
      const name = this.ident();
      if (this.is('(') && !OBJ_TYPES.has(type)) {
        this.eat('(');
        const params: Func['params'] = [];
        if (this.is('void') && this.is(')', 1)) this.next();
        while (!this.is(')')) {
          const pt = this.type();
          if (!pt) throw new SketchError('Expected a parameter type', this.peek().line);
          if (this.is('&') || this.is('*')) throw new SketchError('Pointers and references are not supported in the simulator.', this.peek().line);
          params.push({ type: pt, name: this.ident() });
          if (!this.is(')')) this.eat(',');
        }
        this.eat(')');
        if (this.is(';')) {
          this.next(); // prototype
          continue;
        }
        funcs.set(name, { name, ret: type, params, body: this.block() });
      } else {
        globals.push(this.declRest(type, name, line));
      }
    }
    return { globals, funcs };
  }

  private declRest(type: string, first: string, line: number): Stmt {
    const vars: Array<{ name: string; init?: Expr; ctorArgs?: Expr[] }> = [];
    let name = first;
    for (;;) {
      if (this.is('[')) throw new SketchError('Arrays are not supported in the simulator yet.', line);
      if (this.is('=')) {
        this.next();
        vars.push({ name, init: this.expr() });
      } else if (this.is('(')) {
        this.next();
        const args: Expr[] = [];
        while (!this.is(')')) {
          args.push(this.expr());
          if (!this.is(')')) this.eat(',');
        }
        this.eat(')');
        vars.push({ name, ctorArgs: args });
      } else vars.push({ name });
      if (!this.is(',')) break;
      this.next();
      name = this.ident();
    }
    this.eat(';');
    return { t: 'decl', type, vars, line };
  }

  private block(): Stmt {
    const line = this.eat('{').line;
    const body: Stmt[] = [];
    while (!this.is('}')) {
      if (this.peek().k === 'eof') throw new SketchError('Missing "}"', line);
      body.push(this.stmt());
    }
    this.eat('}');
    return { t: 'block', body, line };
  }

  private stmt(): Stmt {
    const tok = this.peek();
    const line = tok.line;
    if (this.is('{')) return this.block();
    if (this.is(';')) {
      this.next();
      return { t: 'empty', line };
    }
    if (this.is('if')) {
      this.next();
      this.eat('(');
      const c = this.expr();
      this.eat(')');
      const a = this.stmt();
      let b: Stmt | undefined;
      if (this.is('else')) {
        this.next();
        b = this.stmt();
      }
      return { t: 'if', c, a, b, line };
    }
    if (this.is('while')) {
      this.next();
      this.eat('(');
      const c = this.expr();
      this.eat(')');
      return { t: 'while', c, body: this.stmt(), line };
    }
    if (this.is('do')) {
      this.next();
      const body = this.stmt();
      this.eat('while');
      this.eat('(');
      const c = this.expr();
      this.eat(')');
      this.eat(';');
      return { t: 'do', c, body, line };
    }
    if (this.is('for')) {
      this.next();
      this.eat('(');
      let init: Stmt | undefined;
      if (!this.is(';')) {
        const ty = this.type();
        if (ty) init = this.declRest(ty, this.ident(), line);
        else {
          init = { t: 'expr', e: this.expr(), line };
          this.eat(';');
        }
      } else this.eat(';');
      const c = this.is(';') ? undefined : this.expr();
      this.eat(';');
      const step = this.is(')') ? undefined : this.expr();
      this.eat(')');
      return { t: 'for', init, c, step, body: this.stmt(), line };
    }
    if (this.is('return')) {
      this.next();
      const e = this.is(';') ? undefined : this.expr();
      this.eat(';');
      return { t: 'return', e, line };
    }
    if (this.is('break') || this.is('continue')) {
      const k = this.next().v as 'break' | 'continue';
      this.eat(';');
      return { t: k, line };
    }
    if (this.is('switch')) throw new SketchError('switch is not supported in the simulator yet: use if / else if.', line);
    const ty = this.type();
    if (ty) return this.declRest(ty, this.ident(), line);
    const e = this.expr();
    this.eat(';');
    return { t: 'expr', e, line };
  }

  expr(): Expr {
    return this.assign();
  }

  private assign(): Expr {
    const left = this.ternary();
    const t = this.peek();
    if (t.k === 'op' && ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='].includes(t.v)) {
      if (left.t !== 'var') throw new SketchError('You can only assign to a variable.', t.line);
      this.next();
      return { t: 'assign', op: t.v, target: left.name, e: this.assign(), line: t.line };
    }
    return left;
  }

  private ternary(): Expr {
    const c = this.binary(0);
    if (this.is('?')) {
      const line = this.next().line;
      const a = this.expr();
      this.eat(':');
      const b = this.ternary();
      return { t: 'tern', c, a, b, line };
    }
    return c;
  }

  private static PREC: Record<string, number> = {
    '||': 1,
    '&&': 2,
    '|': 3,
    '^': 4,
    '&': 5,
    '==': 6,
    '!=': 6,
    '<': 7,
    '>': 7,
    '<=': 7,
    '>=': 7,
    '<<': 8,
    '>>': 8,
    '+': 9,
    '-': 9,
    '*': 10,
    '/': 10,
    '%': 10,
  };

  private binary(min: number): Expr {
    let left = this.unary();
    for (;;) {
      const t = this.peek();
      const prec = t.k === 'op' ? Parser.PREC[t.v] : undefined;
      if (prec === undefined || prec <= min - 1 || prec < min) break;
      this.next();
      const right = this.binary(prec + 1);
      left = { t: 'bin', op: t.v, a: left, b: right, line: t.line };
    }
    return left;
  }

  private unary(): Expr {
    const t = this.peek();
    if (t.k === 'op' && ['!', '-', '+', '~'].includes(t.v)) {
      this.next();
      return { t: 'un', op: t.v, e: this.unary(), line: t.line };
    }
    if (t.k === 'op' && (t.v === '++' || t.v === '--')) {
      this.next();
      const name = this.ident();
      return { t: 'incdec', op: t.v, prefix: true, target: name, line: t.line };
    }
    // (float) x style casts
    if (this.is('(') && this.peek(1).k === 'id' && NUM_TYPES.has(this.peek(1).v) && this.is(')', 2)) {
      this.next();
      const type = this.next().v;
      this.next();
      return { t: 'cast', type, e: this.unary(), line: t.line };
    }
    return this.postfix();
  }

  private postfix(): Expr {
    const e = this.primary();
    const t = this.peek();
    if (t.k === 'op' && (t.v === '++' || t.v === '--')) {
      if (e.t !== 'var') throw new SketchError(`${t.v} needs a variable`, t.line);
      this.next();
      return { t: 'incdec', op: t.v, prefix: false, target: e.name, line: t.line };
    }
    return e;
  }

  private args(): Expr[] {
    this.eat('(');
    const args: Expr[] = [];
    while (!this.is(')')) {
      args.push(this.expr());
      if (!this.is(')')) this.eat(',');
    }
    this.eat(')');
    return args;
  }

  private primary(): Expr {
    const t = this.next();
    if (t.k === 'num') return { t: 'num', v: Number(t.v), float: Boolean(t.float), line: t.line };
    if (t.k === 'char') return { t: 'num', v: Number(t.v), float: false, line: t.line };
    if (t.k === 'str') return { t: 'str', v: t.v, line: t.line };
    if (t.k === 'op' && t.v === '(') {
      const e = this.expr();
      this.eat(')');
      return e;
    }
    if (t.k === 'id') {
      if (NUM_TYPES.has(t.v) && this.is('(')) return { t: 'cast', type: t.v, e: this.args()[0], line: t.line }; // int(x)
      if (this.is('.')) {
        this.next();
        const name = this.ident();
        return { t: 'method', obj: t.v, name, args: this.args(), line: t.line };
      }
      if (this.is('(')) return { t: 'call', name: t.v, args: this.args(), line: t.line };
      if (this.is('[')) throw new SketchError('Arrays are not supported in the simulator yet.', t.line);
      return { t: 'var', name: t.v, line: t.line };
    }
    throw new SketchError(`Unexpected "${t.v || 'end of sketch'}"`, t.line);
  }
}

/* ───────── Values and board ───────── */

type Value = { k: 'n'; n: number; f: boolean } | { k: 's'; s: string };
const num = (n: number, f = false): Value => ({ k: 'n', n, f });
const toNum = (v: Value, line: number) => {
  if (v.k !== 'n') throw new SketchError('Text cannot be used as a number here.', line);
  return v.n;
};
const truthy = (v: Value) => (v.k === 'n' ? v.n !== 0 : v.s.length > 0);

const PIN_CONST: Record<string, number> = { HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, LED_BUILTIN: 13, A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, true: 1, false: 0 };
export const pinNumber = (pin: number | string) => (typeof pin === 'number' ? pin : (PIN_CONST[pin] ?? Number(pin)));

function coerce(type: string, v: Value, line: number): Value {
  if (v.k === 's') {
    if (type === 'char') return v;
    throw new SketchError(`Text cannot be stored in a ${type}.`, line);
  }
  switch (type) {
    case 'float':
    case 'double':
      return num(v.n, true);
    case 'bool':
    case 'boolean':
      return num(v.n !== 0 ? 1 : 0);
    case 'byte':
    case 'uint8_t':
      return num(((Math.trunc(v.n) % 256) + 256) % 256);
    case 'int':
    case 'short':
    case 'int16_t': {
      const x = Math.trunc(v.n) & 0xffff;
      return num(x >= 0x8000 ? x - 0x10000 : x);
    }
    case 'char':
      return num(Math.trunc(v.n));
    default:
      return num(Math.trunc(v.n));
  }
}

/** Everything the sketch can touch. The UI reads it after each frame. */
export interface BoardState {
  modes: Record<number, 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP'>;
  /** Digital output level 0/1 per pin. */
  digital: Record<number, number>;
  /** PWM duty 0–255 per pin (set by analogWrite). */
  pwm: Record<number, number>;
  tone: { pin: number; freq: number } | null;
  servo: Record<number, number>;
  lcd: { lines: [string, string]; cursor: [number, number]; backlight: boolean } | null;
  serial: string[];
  /** Lines printed since the start (serial keeps only the last 200). */
  printed: number;
}

/** Inputs the learner controls: button presses and slider values. */
export interface BoardInputs {
  /** Pins with a pressed button (connects the pin to GND). */
  pressed: Set<number>;
  /** analogRead values per analog pin number (14–19), 0–1023. */
  analog: Record<number, number>;
  /** Ultrasonic sensors: echo pin → distance in cm. */
  distanceCm: Record<number, number>;
}

type Signal = { kind: 'return'; v?: Value } | { kind: 'break' } | { kind: 'continue' };
type Step = Generator<number, Value, unknown>;

/** Yields virtual microseconds to wait. */
export class Sketch {
  board: BoardState = { modes: {}, digital: {}, pwm: {}, tone: null, servo: {}, lcd: null, serial: [], printed: 0 };
  private funcs: Map<string, Func>;
  private globalsAst: Stmt[];
  private globals = new Map<string, { type: string; v: Value; obj?: string; pin?: number }>();
  private scopes: Array<Map<string, { type: string; v: Value }>> = [];
  private serialLine = '';
  private ops = 0;
  /** Virtual time in µs (millis() = time / 1000). */
  time = 0;
  private depth = 0;

  constructor(
    source: string,
    private inputs: BoardInputs,
  ) {
    const { toks, includes } = tokenize(source);
    for (const inc of includes) {
      if (!['Servo.h', 'Wire.h', 'LiquidCrystal_I2C.h'].includes(inc)) throw new SketchError(`The simulator doesn't include the library ${inc}.`, 1);
    }
    const { globals, funcs } = new Parser(toks).program();
    this.globalsAst = globals;
    this.funcs = funcs;
    if (!funcs.has('setup')) throw new SketchError('Every sketch needs a void setup() function.', 1);
    if (!funcs.has('loop')) throw new SketchError('Every sketch needs a void loop() function.', 1);
  }

  /** The whole program: globals, setup() once, loop() forever. */
  *run(): Generator<number, void, unknown> {
    for (const g of this.globalsAst) yield* this.exec(g, true);
    yield* this.callFunc('setup', [], 0);
    for (;;) {
      yield* this.callFunc('loop', [], 0);
      yield 10; // loop() itself takes a few microseconds
    }
  }

  private print(text: string, newline: boolean) {
    this.serialLine += text;
    if (newline) {
      this.board.serial.push(this.serialLine);
      this.board.printed++;
      this.serialLine = '';
      if (this.board.serial.length > 200) this.board.serial.splice(0, this.board.serial.length - 200);
    }
  }

  private fmt(v: Value, digits?: number) {
    if (v.k === 's') return v.s;
    if (v.f) return v.n.toFixed(digits ?? 2);
    return String(v.n);
  }

  private lookup(name: string, line: number) {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const hit = this.scopes[i].get(name);
      if (hit) return hit;
    }
    const g = this.globals.get(name);
    if (g) return g;
    if (name in PIN_CONST) return { type: 'const', v: num(PIN_CONST[name]) };
    throw new SketchError(`"${name}" is not declared. Check the spelling, or declare it first.`, line);
  }

  private *exec(s: Stmt, global = false): Generator<number, Signal | undefined, unknown> {
    if (++this.ops % 200 === 0) yield 1; // keep the page responsive in busy loops
    switch (s.t) {
      case 'decl':
        for (const d of s.vars) {
          if (OBJ_TYPES.has(s.type)) {
            if (s.type === 'LiquidCrystal_I2C') this.board.lcd = { lines: [' '.repeat(16), ' '.repeat(16)], cursor: [0, 0], backlight: false };
            this.globals.set(d.name, { type: s.type, v: num(0), obj: s.type });
            continue;
          }
          const v = d.init ? coerce(s.type, yield* this.eval(d.init), s.line) : num(0, s.type === 'float' || s.type === 'double');
          const scope = global || !this.scopes.length ? this.globals : this.scopes[this.scopes.length - 1];
          scope.set(d.name, { type: s.type, v });
        }
        return;
      case 'expr':
        yield* this.eval(s.e);
        return;
      case 'empty':
        return;
      case 'block': {
        this.scopes.push(new Map());
        try {
          for (const b of s.body) {
            const sig = yield* this.exec(b);
            if (sig) return sig;
          }
        } finally {
          this.scopes.pop();
        }
        return;
      }
      case 'if':
        if (truthy(yield* this.eval(s.c))) return yield* this.exec(s.a);
        if (s.b) return yield* this.exec(s.b);
        return;
      case 'while':
        while (truthy(yield* this.eval(s.c))) {
          const sig = yield* this.exec(s.body);
          if (sig?.kind === 'break') break;
          if (sig?.kind === 'return') return sig;
          yield 1;
        }
        return;
      case 'do':
        do {
          const sig = yield* this.exec(s.body);
          if (sig?.kind === 'break') break;
          if (sig?.kind === 'return') return sig;
          yield 1;
        } while (truthy(yield* this.eval(s.c)));
        return;
      case 'for': {
        this.scopes.push(new Map());
        try {
          if (s.init) yield* this.exec(s.init);
          while (!s.c || truthy(yield* this.eval(s.c))) {
            const sig = yield* this.exec(s.body);
            if (sig?.kind === 'break') break;
            if (sig?.kind === 'return') return sig;
            if (s.step) yield* this.eval(s.step);
            yield 1;
          }
        } finally {
          this.scopes.pop();
        }
        return;
      }
      case 'return':
        return { kind: 'return', v: s.e ? yield* this.eval(s.e) : undefined };
      case 'break':
        return { kind: 'break' };
      case 'continue':
        return { kind: 'continue' };
    }
  }

  private *callFunc(name: string, args: Value[], line: number): Step {
    const f = this.funcs.get(name);
    if (!f) throw new SketchError(`There is no function called ${name}().`, line);
    if (args.length !== f.params.length) throw new SketchError(`${name}() needs ${f.params.length} value(s) but got ${args.length}.`, line);
    if (++this.depth > 200) throw new SketchError(`${name}() calls itself too many times.`, line);
    const saved = this.scopes;
    this.scopes = [new Map(f.params.map((p, i) => [p.name, { type: p.type, v: coerce(p.type, args[i], line) }]))];
    try {
      const sig = yield* this.exec(f.body);
      const out = sig?.kind === 'return' && sig.v ? sig.v : num(0);
      return f.ret === 'void' ? num(0) : coerce(f.ret, out, line);
    } finally {
      this.scopes = saved;
      this.depth--;
    }
  }

  private assignTo(name: string, v: Value, line: number) {
    const slot = this.lookup(name, line);
    if (slot.type === 'const') throw new SketchError(`${name} is a constant and cannot change.`, line);
    slot.v = coerce(slot.type, v, line);
    return slot.v;
  }

  private arith(op: string, a: Value, b: Value, line: number): Value {
    if (op === '+' && (a.k === 's' || b.k === 's')) throw new SketchError('Join text with separate Serial.print() calls instead of +.', line);
    const x = toNum(a, line);
    const y = toNum(b, line);
    const f = (a.k === 'n' && a.f) || (b.k === 'n' && b.f);
    switch (op) {
      case '+':
        return num(x + y, f);
      case '-':
        return num(x - y, f);
      case '*':
        return num(x * y, f);
      case '/':
        if (y === 0) {
          if (f) return num(x === 0 ? NaN : x > 0 ? Infinity : -Infinity, true);
          throw new SketchError('Division by zero: on a real board this gives a meaningless number.', line);
        }
        return f ? num(x / y, true) : num(Math.trunc(x / y));
      case '%':
        if (y === 0) throw new SketchError('Remainder by zero.', line);
        return num(Math.trunc(x) % Math.trunc(y));
      case '<':
        return num(x < y ? 1 : 0);
      case '>':
        return num(x > y ? 1 : 0);
      case '<=':
        return num(x <= y ? 1 : 0);
      case '>=':
        return num(x >= y ? 1 : 0);
      case '==':
        return num(x === y ? 1 : 0);
      case '!=':
        return num(x !== y ? 1 : 0);
      case '&':
        return num(x & y);
      case '|':
        return num(x | y);
      case '^':
        return num(x ^ y);
      case '<<':
        return num(x << y);
      case '>>':
        return num(x >> y);
    }
    throw new SketchError(`Unknown operator ${op}`, line);
  }

  private *eval(e: Expr): Step {
    switch (e.t) {
      case 'num':
        return num(e.v, e.float);
      case 'str':
        return { k: 's', s: e.v };
      case 'var':
        return this.lookup(e.name, e.line).v;
      case 'cast':
        return coerce(e.type, yield* this.eval(e.e), e.line);
      case 'un': {
        const v = yield* this.eval(e.e);
        if (e.op === '!') return num(truthy(v) ? 0 : 1);
        const n = toNum(v, e.line);
        if (e.op === '-') return num(-n, v.k === 'n' && v.f);
        if (e.op === '~') return num(~n);
        return v;
      }
      case 'bin': {
        if (e.op === '&&') return num(truthy(yield* this.eval(e.a)) && truthy(yield* this.eval(e.b)) ? 1 : 0);
        if (e.op === '||') return num(truthy(yield* this.eval(e.a)) || truthy(yield* this.eval(e.b)) ? 1 : 0);
        const a = yield* this.eval(e.a);
        const b = yield* this.eval(e.b);
        return this.arith(e.op, a, b, e.line);
      }
      case 'tern':
        return truthy(yield* this.eval(e.c)) ? yield* this.eval(e.a) : yield* this.eval(e.b);
      case 'assign': {
        const v = yield* this.eval(e.e);
        if (e.op === '=') return this.assignTo(e.target, v, e.line);
        const cur = this.lookup(e.target, e.line).v;
        return this.assignTo(e.target, this.arith(e.op.slice(0, -1), cur, v, e.line), e.line);
      }
      case 'incdec': {
        const cur = this.lookup(e.target, e.line).v;
        const next = this.assignTo(e.target, this.arith(e.op === '++' ? '+' : '-', cur, num(1), e.line), e.line);
        return e.prefix ? next : cur;
      }
      case 'call': {
        const args: Value[] = [];
        for (const a of e.args) args.push(yield* this.eval(a));
        return yield* this.builtin(e.name, args, e.line);
      }
      case 'method': {
        const args: Value[] = [];
        for (const a of e.args) args.push(yield* this.eval(a));
        return this.method(e.obj, e.name, args, e.line);
      }
    }
  }

  private pinArg(v: Value | undefined, line: number) {
    if (!v) throw new SketchError('A pin number is missing.', line);
    const p = toNum(v, line);
    if (p < 0 || p > 19) throw new SketchError(`Pin ${p} doesn't exist on an Arduino Uno (0–13, A0–A5).`, line);
    return p;
  }

  private *builtin(name: string, a: Value[], line: number): Step {
    const n = (i: number) => toNum(a[i] ?? num(0), line);
    switch (name) {
      case 'pinMode': {
        const pin = this.pinArg(a[0], line);
        this.board.modes[pin] = n(1) === 1 ? 'OUTPUT' : n(1) === 2 ? 'INPUT_PULLUP' : 'INPUT';
        return num(0);
      }
      case 'digitalWrite': {
        const pin = this.pinArg(a[0], line);
        this.board.digital[pin] = n(1) ? 1 : 0;
        delete this.board.pwm[pin];
        return num(0);
      }
      case 'digitalRead': {
        const pin = this.pinArg(a[0], line);
        if (this.inputs.pressed.has(pin)) return num(0); // button to GND
        if (this.board.modes[pin] === 'INPUT_PULLUP') return num(1);
        if (pin in this.inputs.distanceCm) return num(0);
        return num(this.board.digital[pin] ?? 0);
      }
      case 'analogRead': {
        const pin = this.pinArg(a[0], line);
        const p = pin < 14 ? pin + 14 : pin;
        yield 100; // an analog read takes ~100 µs
        return num(Math.round(Math.max(0, Math.min(1023, this.inputs.analog[p] ?? 0))));
      }
      case 'analogWrite': {
        const pin = this.pinArg(a[0], line);
        if (![3, 5, 6, 9, 10, 11].includes(pin)) throw new SketchError(`Pin ${pin} can't do analogWrite (PWM). Use 3, 5, 6, 9, 10 or 11.`, line);
        const duty = Math.max(0, Math.min(255, Math.trunc(n(1))));
        this.board.pwm[pin] = duty;
        this.board.digital[pin] = duty > 0 ? 1 : 0;
        return num(0);
      }
      case 'delay': {
        const ms = Math.max(0, n(0));
        yield ms * 1000;
        return num(0);
      }
      case 'delayMicroseconds':
        yield Math.max(0, n(0));
        return num(0);
      case 'millis':
        return num(Math.floor(this.time / 1000));
      case 'micros':
        return num(Math.floor(this.time));
      case 'map': {
        const [x, inMin, inMax, outMin, outMax] = [n(0), n(1), n(2), n(3), n(4)];
        if (inMax === inMin) throw new SketchError('map() needs two different input limits.', line);
        return num(Math.trunc(((x - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin));
      }
      case 'constrain':
        return num(Math.min(Math.max(n(0), n(1)), n(2)), a.some((v) => v.k === 'n' && v.f));
      case 'min':
        return num(Math.min(n(0), n(1)), a.some((v) => v.k === 'n' && v.f));
      case 'max':
        return num(Math.max(n(0), n(1)), a.some((v) => v.k === 'n' && v.f));
      case 'abs':
        return num(Math.abs(n(0)), a[0]?.k === 'n' && a[0].f);
      case 'sqrt':
        return num(Math.sqrt(n(0)), true);
      case 'pow':
        return num(Math.pow(n(0), n(1)), true);
      case 'random':
        return a.length >= 2 ? num(n(0) + Math.floor(Math.random() * (n(1) - n(0)))) : num(Math.floor(Math.random() * n(0)));
      case 'randomSeed':
        return num(0);
      case 'tone':
        this.board.tone = { pin: this.pinArg(a[0], line), freq: n(1) };
        return num(0);
      case 'noTone':
        this.board.tone = null;
        return num(0);
      case 'pulseIn': {
        const pin = this.pinArg(a[0], line);
        const cm = this.inputs.distanceCm[pin];
        if (cm === undefined) {
          yield 1_000_000; // default 1 s timeout
          return num(0);
        }
        const us = Math.round((cm * 2) / 0.0343);
        yield us;
        return num(us);
      }
      default:
        return yield* this.callFunc(name, a, line);
    }
  }

  private method(obj: string, name: string, a: Value[], line: number): Value {
    if (obj === 'Serial') {
      if (name === 'begin') return num(0);
      if (name === 'print' || name === 'println') {
        const digits = a[1] ? toNum(a[1], line) : undefined;
        this.print(a[0] ? this.fmt(a[0], digits) : '', name === 'println');
        return num(0);
      }
      if (name === 'available') return num(0);
      throw new SketchError(`Serial.${name}() is not available in the simulator.`, line);
    }
    const slot = this.globals.get(obj);
    if (!slot?.obj) throw new SketchError(`"${obj}" is not an object with functions.`, line);
    if (slot.obj === 'Servo') {
      if (name === 'attach') {
        slot.pin = this.pinArg(a[0], line);
        this.board.servo[slot.pin] = this.board.servo[slot.pin] ?? 90;
        return num(0);
      }
      if (slot.pin === undefined) throw new SketchError(`Call ${obj}.attach(pin) before moving the servo.`, line);
      if (name === 'write') {
        this.board.servo[slot.pin] = Math.max(0, Math.min(180, Math.trunc(toNum(a[0] ?? num(0), line))));
        return num(0);
      }
      if (name === 'read') return num(this.board.servo[slot.pin] ?? 90);
      if (name === 'detach') return num(0);
      throw new SketchError(`Servo has no ${name}() function.`, line);
    }
    // LiquidCrystal_I2C
    const lcd = this.board.lcd!;
    switch (name) {
      case 'init':
      case 'begin':
        lcd.lines = [' '.repeat(16), ' '.repeat(16)];
        lcd.cursor = [0, 0];
        return num(0);
      case 'backlight':
        lcd.backlight = true;
        return num(0);
      case 'noBacklight':
        lcd.backlight = false;
        return num(0);
      case 'clear':
        lcd.lines = [' '.repeat(16), ' '.repeat(16)];
        lcd.cursor = [0, 0];
        return num(0);
      case 'setCursor':
        lcd.cursor = [Math.max(0, Math.min(15, toNum(a[0] ?? num(0), line))), Math.max(0, Math.min(1, toNum(a[1] ?? num(0), line)))];
        return num(0);
      case 'print': {
        const text = a[0] ? this.fmt(a[0]) : '';
        const row = lcd.cursor[1];
        let col = lcd.cursor[0];
        const chars = lcd.lines[row].split('');
        for (const ch of text) {
          if (col > 15) break;
          chars[col++] = ch;
        }
        lcd.lines[row] = chars.join('');
        lcd.cursor = [col, row];
        return num(0);
      }
      default:
        throw new SketchError(`The LCD has no ${name}() function in the simulator.`, line);
    }
  }
}

/**
 * Drives a sketch in real time: each animation frame advances virtual time by the real time
 * that passed (times `speed`), running the sketch until it waits again.
 */
export class Runner {
  private gen: Generator<number, void, unknown>;
  private waitUntil = 0;
  constructor(public sketch: Sketch) {
    this.gen = sketch.run();
  }

  /** Advance by `ms` of real time. Returns false when the sketch stopped (error thrown to caller). */
  advance(ms: number, speed = 1): void {
    const target = this.sketch.time + ms * 1000 * speed;
    let budget = 50_000; // statement batches per frame
    while (budget-- > 0) {
      if (this.waitUntil > target) {
        this.sketch.time = target;
        return;
      }
      this.sketch.time = Math.max(this.sketch.time, this.waitUntil);
      const r = this.gen.next();
      if (r.done) return;
      this.waitUntil = this.sketch.time + r.value;
    }
    // A loop with no delay(): time still moves so millis() keeps counting.
    this.sketch.time = target;
  }
}
