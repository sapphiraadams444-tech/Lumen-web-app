import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Plug, Plus, RotateCcw, X } from '../../../components/ui/icons';
import { Button } from '../../../components/ui/Button';
import type { SimPart } from '../../../shared/lessonPackage';
import { cn } from '../../../lib/cn';
import { BENCH_COLUMNS, benchColumns, sensorKind } from './scene';

/** A part on the learner's bench: the lesson's parts to start with, then whatever they add, rewire or unplug. */
export interface BenchItem {
  uid: number;
  part: SimPart;
  plugged: boolean;
}

export type AddKind = 'led' | 'rgb' | 'button' | 'pot' | 'light' | 'temp' | 'buzzer' | 'servo' | 'ultrasonic' | 'lcd';
const ADD_KINDS: AddKind[] = ['led', 'button', 'pot', 'light', 'temp', 'buzzer', 'rgb', 'servo', 'ultrasonic', 'lcd'];
const DIGITAL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const PWM = [3, 5, 6, 9, 10, 11];
const ANALOG = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
const COLORS = ['red', 'yellow', 'green', 'blue', 'white'] as const;
const MAX_PARTS = 10;
/** Parts that sit at a fixed spot beside the breadboard: one of each. */
const SINGLE: AddKind[] = ['servo', 'ultrasonic', 'lcd'];

export function kindOf(p: SimPart): AddKind | 'soil' {
  if (p.kind !== 'sensor') return p.kind;
  const k = sensorKind(p);
  return k === 'tmp36' ? 'temp' : k === 'soil' ? 'soil' : 'light';
}

function usedPins(items: BenchItem[]) {
  const digital = new Set<number>();
  const analog = new Set<string>();
  for (const { part: p } of items) {
    if (p.kind === 'led' || p.kind === 'button' || p.kind === 'buzzer' || p.kind === 'servo') digital.add(p.pin);
    if (p.kind === 'rgb') p.pins.forEach((x) => digital.add(x));
    if (p.kind === 'ultrasonic') [p.trig, p.echo].forEach((x) => digital.add(x));
    if (p.kind === 'pot' || p.kind === 'sensor') analog.add(p.pin);
    if (p.kind === 'lcd') ['A4', 'A5'].forEach((x) => analog.add(x));
  }
  return { digital, analog };
}

/** A new part on free pins, or null if the bench has no room for it. */
export function newPart(kind: AddKind, items: BenchItem[], labels: { light: string; temp: string; unit: string }): SimPart | null {
  if (items.length >= MAX_PARTS) return null;
  if (SINGLE.includes(kind) && items.some((i) => kindOf(i.part) === kind)) return null;
  const { digital, analog } = usedPins(items);
  const take = (from: number[]) => {
    const pin = from.find((x) => !digital.has(x)) ?? DIGITAL.find((x) => !digital.has(x));
    if (pin !== undefined) digital.add(pin);
    return pin;
  };
  const takeAnalog = () => ANALOG.find((x) => !analog.has(x)) ?? null;
  let part: SimPart | null = null;
  if (kind === 'led') {
    const pin = take([13, 12, 11, 10, 9, 8, 7]);
    if (pin !== undefined) part = { kind: 'led', pin, color: COLORS[items.filter((i) => i.part.kind === 'led').length % COLORS.length] };
  } else if (kind === 'button') {
    const pin = take([2, 4, 7, 8, 12]);
    if (pin !== undefined) part = { kind: 'button', pin };
  } else if (kind === 'buzzer') {
    const pin = take([8, 7, 4]);
    if (pin !== undefined) part = { kind: 'buzzer', pin };
  } else if (kind === 'servo') {
    const pin = take([9, ...PWM]);
    if (pin !== undefined) part = { kind: 'servo', pin };
  } else if (kind === 'rgb') {
    const [r, g, b] = [take(PWM), take(PWM), take(PWM)];
    if (r !== undefined && g !== undefined && b !== undefined) part = { kind: 'rgb', pins: [r, g, b] };
  } else if (kind === 'ultrasonic') {
    const [trig, echo] = [take([9, 7]), take([10, 8])];
    if (trig !== undefined && echo !== undefined) part = { kind: 'ultrasonic', trig, echo };
  } else if (kind === 'lcd') {
    part = analog.has('A4') || analog.has('A5') ? null : { kind: 'lcd' };
  } else {
    const pin = takeAnalog();
    if (pin && kind === 'pot') part = { kind: 'pot', pin };
    if (pin && kind === 'light') part = { kind: 'sensor', pin, label: labels.light, min: 0, max: 1023, initial: 500, model: 'raw' };
    if (pin && kind === 'temp') part = { kind: 'sensor', pin, label: labels.temp, unit: labels.unit, min: -10, max: 50, initial: 25, model: 'tmp36' };
  }
  if (!part) return null;
  const columns = items.reduce((n, i) => n + benchColumns(i.part), 0);
  return columns + benchColumns(part) <= BENCH_COLUMNS ? part : null;
}

interface Props {
  items: BenchItem[];
  onChange: (next: BenchItem[], added?: BenchItem) => void;
  /** The bench differs from the lesson's own parts. */
  changed: boolean;
  onReset: () => void;
  className?: string;
}

/**
 * The learner's parts: rewire a part to another pin, change an LED's colour, pull a part's wire out of
 * the board (and plug it back), remove parts and add new ones. The 3D bench and the running sketch follow.
 */
export function PartsTray({ items, onChange, changed, onReset, className }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const labels = { light: t('bench.parts.kinds.light'), temp: t('bench.parts.kinds.temp'), unit: t('bench.parts.celsius') };
  const update = (uid: number, f: (i: BenchItem) => BenchItem) => onChange(items.map((i) => (i.uid === uid ? f(i) : i)));
  const setPart = (uid: number, part: SimPart) => update(uid, (i) => ({ ...i, part }));
  const nextUid = items.reduce((m, i) => Math.max(m, i.uid), 0) + 1;

  const select = (label: string, value: string | number, options: Array<string | number>, onPick: (v: string) => void) => (
    <label className="flex items-center gap-1 text-xs font-semibold text-ink-secondary">
      <span>{label}</span>
      <select value={value} onChange={(e) => onPick(e.target.value)} className="h-9 rounded-md border-1.5 border-line bg-surface px-1.5 text-sm font-bold text-ink">
        {options.map((o) => (
          <option key={o} value={o}>
            {String(o)}
          </option>
        ))}
      </select>
    </label>
  );

  const pinControls = (i: BenchItem) => {
    const p = i.part;
    const pin = t('bench.parts.pin');
    switch (p.kind) {
      case 'led':
        return (
          <>
            {select(pin, p.pin, DIGITAL, (v) => setPart(i.uid, { ...p, pin: Number(v) }))}
            <label className="flex items-center gap-1 text-xs font-semibold text-ink-secondary">
              <span>{t('bench.parts.colour')}</span>
              <select
                value={p.color}
                onChange={(e) => setPart(i.uid, { ...p, color: e.target.value as (typeof COLORS)[number] })}
                className="h-9 rounded-md border-1.5 border-line bg-surface px-1.5 text-sm font-bold text-ink"
              >
                {COLORS.map((c) => (
                  <option key={c} value={c}>
                    {t(`bench.parts.colours.${c}`)}
                  </option>
                ))}
              </select>
            </label>
          </>
        );
      case 'button':
      case 'buzzer':
        return select(pin, p.pin, DIGITAL, (v) => setPart(i.uid, { ...p, pin: Number(v) }));
      case 'servo':
        return select(pin, p.pin, DIGITAL, (v) => setPart(i.uid, { ...p, pin: Number(v) }));
      case 'rgb':
        return (['R', 'G', 'B'] as const).map((c, k) => (
          <span key={c}>
            {select(c, p.pins[k], DIGITAL, (v) => {
              const pins = [...p.pins] as [number, number, number];
              pins[k] = Number(v);
              setPart(i.uid, { ...p, pins });
            })}
          </span>
        ));
      case 'ultrasonic':
        return (
          <>
            {select(t('bench.parts.trig'), p.trig, DIGITAL, (v) => setPart(i.uid, { ...p, trig: Number(v) }))}
            {select(t('bench.parts.echo'), p.echo, DIGITAL, (v) => setPart(i.uid, { ...p, echo: Number(v) }))}
          </>
        );
      case 'pot':
      case 'sensor':
        return select(pin, p.pin, ANALOG, (v) => setPart(i.uid, { ...p, pin: v }));
      case 'lcd':
        return <span className="text-xs font-semibold text-ink-secondary">{t('bench.parts.lcdPins')}</span>;
    }
  };

  return (
    <section aria-labelledby={`${id}-parts`} className={cn('flex flex-col gap-3 rounded-xl border-2 border-ink bg-surface p-3 shadow-hard', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={`${id}-parts`} className="mr-auto text-base font-bold">
          {t('bench.parts.title')}
        </h3>
        {changed && (
          <Button size="sm" variant="tertiary" icon={RotateCcw} onClick={onReset}>
            {t('bench.parts.reset')}
          </Button>
        )}
      </div>
      <p className="text-sm text-ink-secondary">{t('bench.parts.note')}</p>
      {items.length > 0 ? (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {items.map((i) => {
            const kind = kindOf(i.part);
            return (
              <li
                key={i.uid}
                className={cn('flex flex-wrap items-center gap-2 rounded-lg border-1.5 p-2', i.plugged ? 'border-line' : 'border-dashed border-warning-strong bg-warning-soft')}
              >
                <span className="min-w-24 flex-1 text-sm font-bold">{t(`bench.parts.kinds.${kind}`)}</span>
                {pinControls(i)}
                <button
                  type="button"
                  aria-pressed={i.plugged}
                  onClick={() => update(i.uid, (x) => ({ ...x, plugged: !x.plugged }))}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-full border-1.5 px-3 text-xs font-bold',
                    i.plugged ? 'border-success bg-success-soft text-ink' : 'border-warning-strong bg-surface text-warning-strong',
                  )}
                >
                  <Plug aria-hidden className="h-4 w-4" />
                  {i.plugged ? t('bench.parts.plugged') : t('bench.parts.unplugged')}
                </button>
                <button
                  type="button"
                  onClick={() => onChange(items.filter((x) => x.uid !== i.uid))}
                  aria-label={t('bench.parts.remove', { part: t(`bench.parts.kinds.${kind}`) })}
                  title={t('bench.parts.remove', { part: t(`bench.parts.kinds.${kind}`) })}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-sunken"
                >
                  <X aria-hidden className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">{t('bench.parts.empty')}</p>
      )}
      <div className="flex flex-col gap-2">
        <p className="text-xs font-bold text-ink-muted">{t('bench.parts.add')}</p>
        <div className="flex flex-wrap gap-2">
          {ADD_KINDS.map((k) => {
            const part = newPart(k, items, labels);
            return (
              <button
                key={k}
                type="button"
                disabled={!part}
                title={part ? undefined : t('bench.parts.noRoom')}
                onClick={() => {
                  if (!part) return;
                  const added = { uid: nextUid, part, plugged: true };
                  onChange([...items, added], added);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-full border-1.5 border-ink bg-surface px-3 text-sm font-semibold hover:bg-surface-sunken disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus aria-hidden className="h-4 w-4" />
                {t(`bench.parts.kinds.${k}`)}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
