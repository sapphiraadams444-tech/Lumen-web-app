import { describe, expect, it } from 'vitest';
import { groupLines, type Stroke } from '../src/features/studio/ink';
import { newPart, type BenchItem } from '../src/features/arduino/workbench/PartsTray';

/** A straight stroke from (x0, y0) to (x1, y1). */
const line = (x0: number, y0: number, x1: number, y1: number): Stroke => Array.from({ length: 9 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * i) / 8 }));
/** A digit-sized vertical mark at (x, y). */
const mark = (x: number, y: number) => line(x, y, x, y + 40);

describe('groupLines (free-form board)', () => {
  it('keeps the order lines were started, wherever they are on the board', () => {
    const strokes = [mark(600, 40), mark(640, 40), mark(80, 300), mark(120, 300), mark(680, 40)];
    const lines = groupLines(strokes);
    expect(lines).toHaveLength(2);
    // Line 1 was started first (top right) even though line 2 is further left; its late stroke still joins it.
    expect(lines[0].strokes).toHaveLength(3);
    expect(lines[0].box.minX).toBe(600);
    expect(lines[1].box.minX).toBe(80);
  });

  it('reads two questions side by side as separate lines', () => {
    const strokes = [mark(40, 40), mark(80, 40), mark(700, 40), mark(740, 40)];
    expect(groupLines(strokes)).toHaveLength(2);
  });

  it('joins the two bars of "=" and a fraction bar to their line', () => {
    const strokes = [mark(40, 40), line(80, 52, 110, 52), line(80, 68, 110, 68), mark(130, 40)];
    expect(groupLines(strokes)).toHaveLength(1);
  });

  it('ignores taps', () => {
    expect(groupLines([[{ x: 10, y: 10 }]])).toHaveLength(0);
  });
});

describe('newPart (adding parts to the Arduino bench)', () => {
  const labels = { light: 'Light', temp: 'Temperature', unit: '°C' };
  const item = (uid: number, part: BenchItem['part']): BenchItem => ({ uid, part, plugged: true });

  it('puts a new LED on a free pin', () => {
    const p = newPart('led', [item(1, { kind: 'led', pin: 13, color: 'red' })], labels);
    expect(p).toMatchObject({ kind: 'led', pin: 12 });
  });

  it('gives sensors free analog pins', () => {
    const p = newPart('light', [item(1, { kind: 'pot', pin: 'A0' })], labels);
    expect(p).toMatchObject({ kind: 'sensor', pin: 'A1', model: 'raw' });
  });

  it('allows one LCD, servo or distance sensor', () => {
    expect(newPart('servo', [item(1, { kind: 'servo', pin: 9 })], labels)).toBeNull();
    expect(newPart('lcd', [], labels)).toEqual({ kind: 'lcd' });
  });

  it('refuses parts when the breadboard is full', () => {
    const leds = [13, 12, 11, 10, 9, 8, 7].map((pin, i) => item(i + 1, { kind: 'led', pin, color: 'red' }));
    expect(newPart('led', leds, labels)).toBeNull(); // 7 × 4 columns = 28: no room for an eighth
  });
});
