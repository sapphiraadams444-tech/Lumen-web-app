import { describe, expect, it } from 'vitest';
import { checkWorking, EXERCISES } from '../src/features/studio/checker';

const ex = (id: string) => EXERCISES.find((e) => e.id === id)!;

describe('studio checker', () => {
  it('accepts a correct solution and finds the answer', () => {
    const r = checkWorking(ex('lin-1'), ['3x + 5 = 20', '3x = 15', 'x = 5']);
    expect(r.firstError).toBe(-1);
    expect(r.solved).toBe(true);
  });
  it('circles the first wrong step: a sign error when moving a term', () => {
    const r = checkWorking(ex('lin-1'), ['3x = 20 + 5', 'x = 25/3']);
    expect(r.firstError).toBe(0);
    expect(r.steps[0]).toEqual({ ok: false, kind: 'sign_error' });
    expect(r.solved).toBe(false);
    // Also when the learner simplifies in the same step, or moves an x term.
    expect(checkWorking(ex('lin-1'), ['3x = 25']).steps[0]).toEqual({ ok: false, kind: 'sign_error' });
    expect(checkWorking(ex('lin-3'), ['5x - 7 = 8']).steps[0]).toEqual({ ok: false, kind: 'not_equivalent' });
    expect(checkWorking(ex('lin-3'), ['5x + 2x - 7 = 8']).steps[0]).toEqual({ ok: false, kind: 'sign_error' });
  });
  it('flags dividing only one side', () => {
    const r = checkWorking(ex('lin-1'), ['3x = 15', 'x = 15']);
    expect(r.firstError).toBe(1);
    expect(r.steps[1]).toEqual({ ok: false, kind: 'one_side_only' });
  });
  it('knows when correct working is not finished yet', () => {
    const r = checkWorking(ex('lin-3'), ['3x - 7 = 8', '3x = 15']);
    expect(r.unfinished).toBe(true);
  });
  it('handles brackets and fractions', () => {
    expect(checkWorking(ex('lin-2'), ['2x - 6 = 10', '2x = 16', 'x = 8']).solved).toBe(true);
    expect(checkWorking(ex('lin-4'), ['x/4 = 4', 'x = 16']).solved).toBe(true);
    expect(checkWorking(ex('lin-5'), ['8x + 4 = 3x + 24', '5x = 20', 'x = 4']).solved).toBe(true);
  });
  it('checks simplification by equivalence', () => {
    expect(checkWorking(ex('sim-1'), ['4x - 2x + 3 + 7', '2x + 10']).solved).toBe(true);
    const wrong = checkWorking(ex('sim-2'), ['3x + 6 - x - 4', '2x + 2']);
    expect(wrong.firstError).toBe(0);
    expect(checkWorking(ex('sim-2'), ['3x + 6 - x + 4', '2x + 10']).solved).toBe(true);
  });
  it('reports unreadable lines as syntax problems', () => {
    expect(checkWorking(ex('lin-1'), ['3x + = 20']).steps[0]).toEqual({ ok: false, kind: 'syntax' });
  });
});
