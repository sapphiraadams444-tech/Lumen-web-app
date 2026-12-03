import { describe, expect, it } from 'vitest';
import { latexToText } from '../src/features/studio/mfr/latex';
import { checkWorking, EXERCISES } from '../src/features/studio/checker';

describe('latexToText (handwriting model output → board text)', () => {
  it.each([
    ['3 x + 5 = 2 0', '3x+5=20'],
    ['2 \\left( x - 3 \\right) = 1 0', '2(x-3)=10'],
    ['\\frac { x } { 4 } + 3 = 7', 'x/4+3=7'],
    ['\\frac { 3 x + 1 } { 2 }', '(3x+1)/2'],
    ['x ^ { 2 } - 5 x + 6 = 0', 'x^2-5x+6=0'],
    ['e ^ { - x }', 'e^(-x)'],
    ['\\sqrt { x + 1 }', '√(x+1)'],
    ['\\int _ { 0 } ^ { 1 } x ^ { 2 } \\, d x', '∫_0^1x^2dx'],
    ['\\lim _ { x \\to 0 } \\frac { \\sin x } { x } = 1', 'lim_(x→0)(sinx)/x=1'],
    ['\\frac { d y } { d x } = 3 x ^ { 2 }', '(dy)/(dx)=3x^2'],
    ['2 x \\times 3 \\leq 1 2', '2x×3≤12'],
    ['\\textsc { x } = 5', 'x=5'],
  ])('%s', (latex, text) => expect(latexToText(latex)).toBe(text));

  it('gives the step checker text it can check', () => {
    const ex = EXERCISES.find((e) => e.prompt === '3x + 5 = 20')!;
    const lines = ['3 x = 1 5', 'x = 5'].map(latexToText);
    expect(checkWorking(ex, lines).solved).toBe(true);
  });

  it('reports a row it cannot read as a syntax step instead of crashing', () => {
    const ex = EXERCISES.find((e) => e.prompt === '3x + 5 = 20')!;
    const res = checkWorking(ex, ['3x=15', 'textscx=5', '∫x^2dx']);
    expect(res.steps.some((s) => !s.ok && s.kind === 'syntax')).toBe(true);
  });
});
