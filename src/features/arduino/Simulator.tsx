import { contentText } from '../../i18n/content';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Play, RotateCcw, Pause, AlertTriangle, Cpu } from '../../components/ui/icons';
import { Button } from '../../components/ui/Button';
import type { SimPart } from '../../shared/lessonPackage';
import { cn } from '../../lib/cn';
import { pinNumber, Runner, Sketch, SketchError, type BoardInputs, type BoardState } from './interpreter';

const LED_COLOURS: Record<string, string> = { red: '#E5484D', yellow: '#F5C518', green: '#30A46C', blue: '#3E63DD', white: '#F1F1F1' };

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

interface Props {
  sketch: string;
  parts: SimPart[];
  /** Called when the learner runs edited code (saved for them, synced as a simulator session). */
  onRun?: (code: string) => void;
  initialCode?: string;
}

/**
 * The offline Arduino simulator: edit the sketch, run it, and watch a virtual board react.
 * Everything runs on the device; nothing is sent to a server.
 */
export function ArduinoSimulator({ sketch, parts, onRun, initialCode }: Props) {
  const { t, i18n } = useTranslation();
  const partLabel = (label: string | undefined) => label === undefined ? undefined : contentText(label, i18n.language);
  const id = useId();
  const [code, setCode] = useState(initialCode ?? sketch);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<{ message: string; line: number } | null>(null);
  const [board, setBoard] = useState<BoardState | null>(null);
  const [, force] = useState(0);
  const [pressed, setPressed] = useState<number[]>([]);
  const inputs = useRef<BoardInputs>(initialInputs(parts));
  const runner = useRef<Runner | null>(null);
  const frame = useRef<number>(0);
  const serialRef = useRef<HTMLPreElement>(null);
  // Slider values shown beside the controls (°C, cm, raw).
  const [display, setDisplay] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      parts.flatMap((p, i) =>
        p.kind === 'sensor' ? [[`p${i}`, p.initial ?? (p.min + p.max) / 2]] : p.kind === 'pot' ? [[`p${i}`, 512]] : p.kind === 'ultrasonic' ? [[`p${i}`, 100]] : [],
      ),
    ),
  );

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setRunning(false);
  }, []);

  useEffect(() => stop, [stop]);

  const start = () => {
    setError(null);
    let sk: Sketch;
    try {
      sk = new Sketch(code, inputs.current);
    } catch (e) {
      if (e instanceof SketchError) setError({ message: e.message, line: e.line });
      return;
    }
    onRun?.(code);
    runner.current = new Runner(sk);
    setBoard(sk.board);
    setRunning(true);
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(100, now - last) : 16;
      last = now;
      try {
        runner.current!.advance(dt);
      } catch (e) {
        setError({ message: e instanceof SketchError ? e.message : String(e), line: e instanceof SketchError ? e.line : 0 });
        setRunning(false);
        force((n) => n + 1);
        return;
      }
      force((n) => n + 1);
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    const el = serialRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  });

  const press = (pin: number, down: boolean) => {
    if (down) inputs.current.pressed.add(pin);
    else inputs.current.pressed.delete(pin);
    setPressed([...inputs.current.pressed]);
  };

  const b = board;
  const level = (pin: number) => (b ? (b.pwm[pin] !== undefined ? b.pwm[pin] / 255 : (b.digital[pin] ?? 0)) : 0);

  return (
    <div className="flex flex-col gap-4 rounded-xl border-1.5 border-line bg-surface p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Cpu aria-hidden className="h-5 w-5 text-ink-secondary" />
        <h3 className="mr-auto font-bold">{t('sim.title')}</h3>
        {running ? (
          <Button size="sm" icon={Pause} onClick={stop}>
            {t('sim.stop')}
          </Button>
        ) : (
          <Button size="sm" variant="primary" icon={Play} onClick={start}>
            {t('sim.run')}
          </Button>
        )}
        <Button
          size="sm"
          variant="tertiary"
          icon={RotateCcw}
          onClick={() => {
            stop();
            setCode(sketch);
            setBoard(null);
            setError(null);
          }}
        >
          {t('sim.reset')}
        </Button>
      </div>

      <label htmlFor={`${id}-code`} className="sr-only">
        {t('sim.codeLabel')}
      </label>
      <textarea
        id={`${id}-code`}
        value={code}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        onChange={(e) => setCode(e.target.value)}
        rows={Math.min(18, code.split('\n').length + 1)}
        className="w-full resize-y rounded-lg bg-ink p-3 font-mono text-sm leading-6 text-ink-inverse focus-visible:outline-accent"
      />

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-danger-soft p-3 text-sm text-ink">
          <AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-danger-strong" />
          <span>{error.line ? t('sim.errorLine', { line: error.line, message: error.message }) : error.message}</span>
        </p>
      )}

      {parts.length > 0 && (
        <div className="flex flex-wrap gap-3" aria-label={t('sim.board')} role="group">
          {parts.map((p, i) => {
            const key = `p${i}`;
            switch (p.kind) {
              case 'led': {
                const on = level(p.pin);
                return (
                  <figure key={key} className="flex min-w-24 flex-col items-center gap-1 rounded-lg bg-surface-sunken p-3">
                    <span
                      aria-hidden
                      className="h-8 w-8 rounded-full border-2 border-ink/30 transition-[box-shadow,opacity] duration-fast"
                      style={{ background: LED_COLOURS[p.color], opacity: 0.25 + 0.75 * on, boxShadow: on > 0 ? `0 0 ${8 + 16 * on}px ${LED_COLOURS[p.color]}` : 'none' }}
                    />
                    <figcaption className="text-xs font-semibold">{partLabel(p.label) ?? t('sim.ledPin', { pin: p.pin })}</figcaption>
                    <span className="sr-only">{on > 0 ? t('sim.on', { percent: Math.round(on * 100) }) : t('sim.off')}</span>
                  </figure>
                );
              }
              case 'rgb': {
                const [r, g, bl] = p.pins.map((pin) => Math.round(level(pin) * 255));
                return (
                  <figure key={key} className="flex min-w-24 flex-col items-center gap-1 rounded-lg bg-surface-sunken p-3">
                    <span aria-hidden className="h-8 w-8 rounded-full border-2 border-ink/30" style={{ background: `rgb(${r},${g},${bl})`, boxShadow: r + g + bl > 0 ? `0 0 14px rgb(${r},${g},${bl})` : 'none' }} />
                    <figcaption className="text-xs font-semibold">{partLabel(p.label) ?? t('sim.rgb')}</figcaption>
                    <span className="sr-only">{t('sim.rgbValue', { r, g, b: bl })}</span>
                  </figure>
                );
              }
              case 'button':
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={pressed.includes(p.pin)}
                    onPointerDown={() => press(p.pin, true)}
                    onPointerUp={() => press(p.pin, false)}
                    onPointerLeave={() => press(p.pin, false)}
                    onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && press(p.pin, true)}
                    onKeyUp={() => press(p.pin, false)}
                    className={cn(
                      'flex min-h-12 min-w-24 flex-col items-center justify-center gap-1 rounded-lg border-2 px-3 py-2 text-xs font-bold',
                      pressed.includes(p.pin) ? 'border-accent bg-accent-soft' : 'border-line-outline bg-surface-sunken',
                    )}
                  >
                    {partLabel(p.label) ?? t('sim.buttonPin', { pin: p.pin })}
                    <span className="font-normal text-ink-muted">{t('sim.hold')}</span>
                  </button>
                );
              case 'pot':
              case 'sensor':
              case 'ultrasonic': {
                const isSensor = p.kind === 'sensor';
                const min = isSensor ? p.min : p.kind === 'pot' ? 0 : 2;
                const max = isSensor ? p.max : p.kind === 'pot' ? 1023 : 400;
                const label = p.kind === 'pot' ? (partLabel(p.label) ?? t('sim.pot')) : p.kind === 'ultrasonic' ? (partLabel(p.label) ?? t('sim.distance')) : partLabel(p.label)!;
                const unit = isSensor ? (p.unit ?? '') : p.kind === 'ultrasonic' ? t('sim.cm') : '';
                return (
                  <label key={key} className="flex min-w-48 flex-1 flex-col gap-1 rounded-lg bg-surface-sunken p-3 text-xs font-semibold">
                    <span>{t('sim.sliderLabel', { label, value: display[key], unit })}</span>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      value={display[key]}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setDisplay((d) => ({ ...d, [key]: v }));
                        if (p.kind === 'ultrasonic') inputs.current.distanceCm[p.echo] = v;
                        else inputs.current.analog[pinNumber(p.pin)] = p.kind === 'sensor' && p.model === 'tmp36' ? tmp36Raw(v) : v;
                      }}
                      className="h-11 w-full accent-accent"
                    />
                  </label>
                );
              }
              case 'buzzer': {
                const tone = b?.tone && b.tone.pin === p.pin ? b.tone.freq : null;
                return (
                  <figure key={key} className={cn('flex min-w-24 flex-col items-center gap-1 rounded-lg p-3', tone ? 'bg-celebrate' : 'bg-surface-sunken')}>
                    <span className="font-display text-lg font-extrabold">{tone ? t('sim.hz', { hz: tone }) : t('sim.silent')}</span>
                    <figcaption className="text-xs font-semibold">{partLabel(p.label) ?? t('sim.buzzer')}</figcaption>
                  </figure>
                );
              }
              case 'servo': {
                const angle = b?.servo[p.pin] ?? 90;
                return (
                  <figure key={key} className="flex min-w-24 flex-col items-center gap-1 rounded-lg bg-surface-sunken p-3">
                    <svg viewBox="0 0 60 36" className="h-10 w-16" aria-hidden>
                      <rect x="18" y="22" width="24" height="12" rx="2" className="fill-ink/70" />
                      <line x1="30" y1="28" x2={30 + 24 * Math.cos(Math.PI - (angle * Math.PI) / 180)} y2={28 - 24 * Math.sin((angle * Math.PI) / 180)} strokeWidth="4" strokeLinecap="round" className="stroke-accent" />
                    </svg>
                    <figcaption className="text-xs font-semibold">{t('sim.servo', { angle })}</figcaption>
                  </figure>
                );
              }
              case 'lcd': {
                const lcd = b?.lcd;
                return (
                  <figure key={key} className="flex flex-col gap-1">
                    <pre
                      aria-label={partLabel(p.label) ?? t('sim.lcd')}
                      className={cn('rounded-md border-4 border-ink p-2 font-mono text-base leading-6', lcd?.backlight ? 'bg-[#9BD36A] text-[#14320A]' : 'bg-[#4B6A35] text-[#14320A]')}
                    >
                      {(lcd?.lines ?? [' '.repeat(16), ' '.repeat(16)]).join('\n')}
                    </pre>
                    <figcaption className="text-xs font-semibold">{partLabel(p.label) ?? t('sim.lcd')}</figcaption>
                  </figure>
                );
              }
            }
          })}
        </div>
      )}

      <div className="flex flex-col gap-1">
        <p className="text-xs font-bold text-ink-muted">{t('sim.serial')}</p>
        <pre ref={serialRef} aria-live="off" className="max-h-40 min-h-16 overflow-auto rounded-lg bg-surface-sunken p-3 font-mono text-xs leading-5">
          {b?.serial.length ? b.serial.join('\n') : t('sim.serialEmpty')}
        </pre>
      </div>
      <p className="text-xs text-ink-muted">{t('sim.note')}</p>
    </div>
  );
}
