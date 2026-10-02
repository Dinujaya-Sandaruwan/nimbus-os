import { describe, expect, it } from 'vitest';

import { translateFormula } from './translate';

describe('translateFormula', () => {
  it('shifts relative parts and keeps absolute ones', () => {
    expect(translateFormula('=A1+$B$1+$C1+D$1', 2, 1)).toBe('=B3+$B$1+$C3+E$1');
    expect(translateFormula('SUM(A1:B2)', 1, 0)).toBe('SUM(A2:B3)');
    expect(translateFormula('=Sheet2!A1*2', 0, 3)).toBe('=Sheet2!D1*2');
  });

  it('shifts whole rows and columns along their own axis only', () => {
    expect(translateFormula('=SUM(A:B)+SUM(1:2)', 3, 2)).toBe('=SUM(C:D)+SUM(4:5)');
    expect(translateFormula('=SUM($A:A)', 0, 1)).toBe('=SUM($A:B)');
  });

  it('gives #REF! for references shifted off the sheet', () => {
    expect(translateFormula('=A2+B5', -2, 0)).toBe('=#REF!+B3');
    expect(translateFormula('=A1#', 0, -1)).toBe('=#REF!');
  });

  it('keeps a mixed range the right way round', () => {
    expect(translateFormula('=SUM(A$5:A1)', 10, 0)).toBe('=SUM(A$5:A11)');
    expect(translateFormula('=SUM(A1:A$5)', 10, 0)).toBe('=SUM(A$5:A11)');
  });

  it('leaves formulas it cannot read, and no-op moves, alone', () => {
    expect(translateFormula('=SUM(A1', 1, 1)).toBe('=SUM(A1');
    expect(translateFormula('=a1 + 1', 0, 0)).toBe('=a1 + 1');
    expect(translateFormula('="A1"&1', 5, 5)).toBe('="A1"&1');
  });
});
