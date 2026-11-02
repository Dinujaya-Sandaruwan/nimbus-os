import { describe, expect, it } from 'vitest';

import { setupEngine } from './engineTestUtils';
import { evaluateSteps, type EvaluationStep } from './evaluateSteps';

/** Each step as its text with the underlined part in [brackets]. */
function marked(steps: EvaluationStep[]): string[] {
  return steps.map(({ text, underline }) =>
    underline
      ? `${text.slice(0, underline.start)}[${text.slice(underline.start, underline.end)}]${text.slice(underline.end)}`
      : text,
  );
}

describe('evaluateSteps', () => {
  it('works out cells, then operators, left to right', () => {
    const { engine, set, at } = setupEngine();
    set('A1', 2);
    set('B1', 3);
    expect(marked(evaluateSteps(engine, '=A1+B1*2', at('C1')))).toEqual([
      '[A1]+B1*2',
      '2+[B1]*2',
      '2+[3*2]',
      '[2+6]',
      '8',
    ]);
  });

  it('leaves a range to the function that reads it, and drops parentheses done', () => {
    const { engine, set, at } = setupEngine();
    set('A1', 1);
    set('A2', 2);
    expect(marked(evaluateSteps(engine, '=(SUM(A1:A2)+1)*2', at('C1')))).toEqual([
      '([SUM(A1:A2)]+1)*2',
      '([3+1])*2',
      '[4*2]',
      '8',
    ]);
  });

  it('shows text quoted, and only the branch IF takes', () => {
    const { engine, set, at } = setupEngine();
    set('A1', 'yes');
    expect(marked(evaluateSteps(engine, '=IF(A1="yes",LEN(A1),1/0)', at('C1')))).toEqual([
      'IF([A1]="yes",LEN(A1),1/0)',
      'IF(["yes"="yes"],LEN(A1),1/0)',
      'IF(TRUE,LEN([A1]),1/0)',
      'IF(TRUE,[LEN("yes")],1/0)',
      '[IF(TRUE,3,1/0)]',
      '3',
    ]);
  });

  it('offers Step In on a reference to a formula', () => {
    const { engine, set, at } = setupEngine();
    set('A1', '=1+1');
    set('A2', 5);
    const steps = evaluateSteps(engine, '=A1+A2', at('C1'));
    expect(steps[0]?.stepIn).toEqual(at('A1'));
    expect(steps[1]?.stepIn).toBeUndefined();
  });

  it('keeps a formula it cannot read as one step', () => {
    const { engine, at } = setupEngine();
    expect(evaluateSteps(engine, '=SUM(', at('C1'))).toEqual([{ text: 'SUM(' }]);
  });
});
