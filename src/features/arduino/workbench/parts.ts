import type { SimPart } from '../../../shared/lessonPackage';
import { BENCH_COLUMNS, benchColumns, sensorKind } from './scene';

/** A part on the learner's bench: the lesson's parts to start with, then whatever they add, rewire or unplug. */
export interface BenchItem {
  uid: number;
  part: SimPart;
  plugged: boolean;
}

export type AddKind = 'led' | 'rgb' | 'button' | 'pot' | 'light' | 'temp' | 'buzzer' | 'servo' | 'ultrasonic' | 'lcd';
export const ADD_KINDS: AddKind[] = ['led', 'button', 'pot', 'light', 'temp', 'buzzer', 'rgb', 'servo', 'ultrasonic', 'lcd'];
export const DIGITAL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const PWM = [3, 5, 6, 9, 10, 11];
export const ANALOG = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
export const COLORS = ['red', 'yellow', 'green', 'blue', 'white'] as const;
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
