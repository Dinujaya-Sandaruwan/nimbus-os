import { describe, expect, it } from 'vitest';

import { setupEngine } from './engineTestUtils';

describe('renameName', () => {
  it('renames a name and the formulas using it, leaving a local name of the same name', () => {
    const { engine, set, get, at } = setupEngine();
    set('A1', 4);
    engine.defineName({ name: 'Rate', formula: 'Sheet1!$A$1' });
    engine.defineName({ name: 'Rate', formula: '10', scope: 2 });
    engine.defineName({ name: 'Double', formula: 'Rate*2' });
    set('B1', '=Rate+1');
    set('Sheet2!B1', '=rate+1');
    set('C1', '=Double');
    engine.renameName('rate', undefined, 'Price');
    const formula = (a1: string) => {
      const { sheetId, row, col } = at(a1);
      return engine.getFormula(sheetId, row, col);
    };
    expect(formula('B1')).toBe('=Price+1');
    expect(formula('Sheet2!B1')).toBe('=rate+1');
    expect(engine.workbook.names.find((name) => name.name === 'Double')?.formula).toBe('Price*2');
    expect(get('B1')).toBe(5);
    expect(get('Sheet2!B1')).toBe(11);
    expect(get('C1')).toBe(8);
    expect(() => engine.renameName('Price', undefined, 'Double')).toThrow();
    expect(() => engine.renameName('Price', undefined, 'A1')).toThrow();
  });
});
