import { describe, expect, it } from 'vitest';

import { setupEngine } from './engineTestUtils';
import { evaluateText, valueText } from './evaluate';

describe('evaluateText and valueText', () => {
  it('works out part of a formula as Function Arguments shows it', () => {
    const { engine, set, at, get } = setupEngine();
    set('A1', 1);
    set('A2', 'two');
    set('A3', true);
    set('B1', '=A1*10');
    const show = (text: string) => {
      const value = evaluateText(engine, text, at('C1'));
      return value === undefined ? undefined : valueText(engine, value);
    };
    expect(show('A1')).toBe('1');
    expect(show('=A2')).toBe('"two"');
    expect(show('A1:A4')).toBe('{1;"two";TRUE;0}');
    expect(show('A1:B1')).toBe('{1,10}');
    expect(show('{1,2;3,4}*2')).toBe('{2,4;6,8}');
    expect(show('1/0')).toBe('#DIV/0!');
    expect(show('SUM(A1,B1)')).toBe('11');
    expect(show('')).toBeUndefined();
    expect(show('SUM(')).toBeUndefined();
    expect(show('A:A')).toMatch(/^\{1;"two";TRUE;0;0.*\.\.\.$/);
    // Nothing changes.
    expect(get('C1')).toBeNull();
  });

  it('reads values as they stand in Manual mode, without calculating', () => {
    const { engine, set, at } = setupEngine();
    engine.setCalcSettings({ mode: 'manual' });
    set('A1', 1);
    set('B1', '=A1+1');
    set('A1', 5);
    const value = evaluateText(engine, 'B1*2', at('C1'));
    expect(value === undefined ? '' : valueText(engine, value)).toBe('4');
    expect(engine.needsCalculation).toBe(true);
  });
});
