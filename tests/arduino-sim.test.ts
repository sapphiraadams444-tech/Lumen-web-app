import { describe, expect, it } from 'vitest';
import { Runner, Sketch, SketchError, type BoardInputs } from '../src/features/arduino/interpreter';
import { ARDUINO_PACKAGES } from '../src/data/arduino/content';

const inputs = (): BoardInputs => ({ pressed: new Set(), analog: {}, distanceCm: {} });

function sketches() {
  const out: Array<[string, string]> = [];
  for (const [key, pkg] of Object.entries(ARDUINO_PACKAGES)) for (const s of pkg.sections ?? []) for (const b of s.blocks) if (b.type === 'simulator') out.push([key, b.sketch]);
  return out;
}

describe('arduino simulator', () => {
  it('runs every sketch in the course for 5 simulated seconds without errors', () => {
    const all = sketches();
    expect(all.length).toBeGreaterThan(10);
    for (const [key, src] of all) {
      const inp = inputs();
      inp.analog[14] = 200;
      inp.analog[15] = 600;
      inp.distanceCm[10] = 15;
      try {
        const sk = new Sketch(src, inp);
        const r = new Runner(sk);
        for (let i = 0; i < 100; i++) r.advance(50);
      } catch (e) {
        throw new Error(`${key}: ${(e as Error).message}`, { cause: e });
      }
    }
  });

  it('blink toggles pin 13 once a second', () => {
    const sk = new Sketch(`void setup(){ pinMode(LED_BUILTIN, OUTPUT); } void loop(){ digitalWrite(LED_BUILTIN, HIGH); delay(1000); digitalWrite(LED_BUILTIN, LOW); delay(1000); }`, inputs());
    const r = new Runner(sk);
    r.advance(500);
    expect(sk.board.digital[13]).toBe(1);
    r.advance(1000);
    expect(sk.board.digital[13]).toBe(0);
  });

  it('does integer and float maths like a real board', () => {
    const sk = new Sketch(`void setup(){ Serial.begin(9600); int a = 7 / 2; float b = 7 / 2.0; long c = 25 * 0.0343 / 2; Serial.println(a); Serial.println(b); Serial.println(c); Serial.println(map(512, 0, 1023, 0, 255)); } void loop(){}`, inputs());
    new Runner(sk).advance(10);
    expect(sk.board.serial).toEqual(['3', '3.50', '0', '127']);
  });

  it('reads a button with INPUT_PULLUP and the TMP36 maths', () => {
    const inp = inputs();
    inp.pressed.add(2);
    inp.analog[14] = Math.round(((0.5 + 25 / 100) / 5) * 1024); // 25 °C
    const sk = new Sketch(`void setup(){ pinMode(2, INPUT_PULLUP); Serial.begin(9600); } void loop(){ Serial.println(digitalRead(2)); float v = analogRead(A0) * 5.0 / 1024.0; Serial.println((v - 0.5) * 100.0); delay(1000); }`, inp);
    new Runner(sk).advance(10);
    expect(sk.board.serial[0]).toBe('0');
    expect(Number(sk.board.serial[1])).toBeCloseTo(25, 0);
  });

  it('gives a line number for mistakes', () => {
    expect(() => new Sketch('void setup() {\n  pinMode(13, OUTPUT)\n}\nvoid loop(){}', inputs())).toThrow(SketchError);
    try {
      new Sketch('void setup() {\n  pinMode(13, OUTPUT)\n}\nvoid loop(){}', inputs());
    } catch (e) {
      expect((e as SketchError).line).toBe(3);
    }
    const sk = new Sketch('void setup(){ foo = 1; } void loop(){}', inputs());
    expect(() => new Runner(sk).advance(10)).toThrow(/not declared/);
  });

  it('does not hang on a loop without delay', () => {
    const sk = new Sketch('int n = 0; void setup(){} void loop(){ n++; }', inputs());
    const t0 = Date.now();
    new Runner(sk).advance(100);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});
