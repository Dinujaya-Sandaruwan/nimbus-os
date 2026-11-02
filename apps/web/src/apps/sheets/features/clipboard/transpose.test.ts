import { describe, expect, it } from 'vitest';

import { transposeFormula } from './transpose';

describe('transposeFormula', () => {
  it('turns relative references on their side', () => {
    // B1 pointing left at A1, moved to A2, points up at A1.
    expect(transposeFormula('=A1*5', { row: 0, col: 1 }, { row: 1, col: 0 })).toBe('=A1*5');
    // A2 pointing up at A1, moved to B1, points left at A1.
    expect(transposeFormula('A1+1', { row: 1, col: 0 }, { row: 0, col: 1 })).toBe('A1+1');
    expect(transposeFormula('SUM(A1:A3)', { row: 3, col: 0 }, { row: 5, col: 5 })).toBe(
      'SUM(C6:E6)',
    );
  });

  it('leaves absolute references and makes ones turned off the sheet #REF!', () => {
    expect(transposeFormula('$A$1+B1', { row: 0, col: 2 }, { row: 2, col: 0 })).toBe('$A$1+A2');
    expect(transposeFormula('A5', { row: 4, col: 3 }, { row: 0, col: 0 })).toBe('#REF!');
  });
});
