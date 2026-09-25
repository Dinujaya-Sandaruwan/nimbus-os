import { describe, expect, it } from 'vitest';

import { INITIAL, press, preview, type CalculatorState, type Key } from './model';

function run(...keys: (Key | string)[]): CalculatorState {
  return keys.reduce<CalculatorState>((state, key) => {
    if (typeof key !== 'string') return press(state, key);
    if (/^[\d.]$/.test(key)) return press(state, { type: 'digit', value: key });
    if ('+−×÷^'.includes(key)) {
      return press(state, { type: 'operator', value: key as '+' | '−' | '×' | '÷' | '^' });
    }
    if (key === '=') return press(state, { type: 'equals' });
    return press(state, { type: 'text', value: key });
  }, INITIAL);
}

describe('calculator', () => {
  it('evaluates with precedence', () => {
    const state = run('2', '+', '3', '×', '4', '=');
    expect(state.result).toBe('14');
    expect(state.history[0]).toEqual({ expression: '2+3×4', result: '14' });
  });

  it('shows a live preview while typing', () => {
    expect(preview(run('1', '2', '÷', '4'))).toBe('3');
    expect(preview(run('1', '÷'))).toBeNull();
  });

  it('replaces a repeated operator but allows a negative number', () => {
    expect(run('5', '+', '×').expression).toBe('5×');
    expect(run('5', '×', '−', '2', '=').result).toBe('-10');
  });

  it('keeps one decimal point per number', () => {
    expect(run('1', '.', '5', '.', '2').expression).toBe('1.52');
    expect(run('1', '.', '5', '+', '.', '5', '=').result).toBe('2');
  });

  it('continues from a result with an operator, starts over with a digit', () => {
    expect(run('6', '×', '7', '=', '+', '1', '=').result).toBe('43');
    expect(run('6', '×', '7', '=', '9').expression).toBe('9');
  });

  it('closes open brackets on equals', () => {
    expect(run('sqrt(', '1', '6', '=').result).toBe('4');
    expect(run('(', '2', '+', '3', ')', '×', '2', '=').result).toBe('10');
  });

  it('negates and takes percentages of the last number', () => {
    expect(press(run('5', '0'), { type: 'percent' }).expression).toBe('0.5');
    const negated = press(run('3', '+', '4'), { type: 'negate' });
    expect(negated.expression).toBe('3+(−4');
    expect(press(negated, { type: 'equals' }).result).toBe('-1');
  });

  it('applies postfix keys to the previous result', () => {
    expect(run('5', '=', '!', '=').result).toBe('120');
  });

  it('switches to degrees', () => {
    const state = press(INITIAL, { type: 'angle' });
    expect(press(run('sin(', '3', '0'), { type: 'angle' }).degrees).toBe(true);
    expect(
      [press(state, { type: 'text', value: 'sin(' })]
        .map((s) => press(s, { type: 'digit', value: '9' }))
        .map((s) => press(s, { type: 'digit', value: '0' }))
        .map((s) => press(s, { type: 'equals' }).result)[0],
    ).toBe('1');
  });

  it('reports errors without losing the expression', () => {
    const state = run('2', '+', ')', '=');
    expect(state.error).toBe('Error');
    expect(state.expression).toBe('2+)');
  });

  it('clears, then clears the history', () => {
    const done = run('1', '+', '1', '=');
    const cleared = press(done, { type: 'clear' });
    expect(cleared.expression).toBe('');
    expect(cleared.history).toHaveLength(1);
    expect(press(cleared, { type: 'clear' }).history).toEqual([]);
  });

  it('deletes whole function names', () => {
    expect(press(run('2', '×', 'sin('), { type: 'backspace' }).expression).toBe('2×');
  });
});
