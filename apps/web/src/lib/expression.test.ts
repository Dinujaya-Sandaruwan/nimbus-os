import { describe, expect, it } from 'vitest';

import { evaluate, formatNumber, tryEvaluate } from './expression';

describe('evaluate', () => {
  it('respects precedence and associativity', () => {
    expect(evaluate('2 + 3 * 4')).toBe(14);
    expect(evaluate('(2 + 3) * 4')).toBe(20);
    expect(evaluate('2 ^ 3 ^ 2')).toBe(512);
    expect(evaluate('-2 ^ 2')).toBe(-4);
    expect(evaluate('10 - 4 - 3')).toBe(3);
    expect(evaluate('7 % 3')).toBe(1);
  });

  it('supports functions, constants and typographic operators', () => {
    expect(evaluate('sqrt(16) + abs(-2)')).toBe(6);
    expect(evaluate('2 × π')).toBeCloseTo(Math.PI * 2);
    expect(evaluate('9 ÷ 3 − 1')).toBe(2);
  });

  it('rejects malformed input', () => {
    expect(() => evaluate('2 +')).toThrow();
    expect(() => evaluate('foo(2)')).toThrow();
    expect(() => evaluate('alert(1)')).toThrow();
  });
});

describe('tryEvaluate', () => {
  it('only treats arithmetic-looking queries as math', () => {
    expect(tryEvaluate('12*12')).toBe(144);
    expect(tryEvaluate('terminal')).toBeNull();
    expect(tryEvaluate('42')).toBeNull();
    expect(tryEvaluate('1/0')).toBeNull();
  });
});

describe('formatNumber', () => {
  it('hides floating point noise', () => {
    expect(formatNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatNumber(1234567)).toBe('1,234,567');
  });
});

describe('scientific functions', () => {
  it('works in degrees when asked', () => {
    expect(evaluate('sin(90)', { degrees: true })).toBeCloseTo(1);
    expect(evaluate('cos(180)', { degrees: true })).toBeCloseTo(-1);
    expect(evaluate('asin(1)', { degrees: true })).toBeCloseTo(90);
    expect(evaluate('sin(90)')).toBeCloseTo(0.894, 3);
  });

  it('snaps trigonometric noise to zero', () => {
    expect(evaluate('sin(pi)')).toBe(0);
    expect(evaluate('sin(180)', { degrees: true })).toBe(0);
  });

  it('computes factorials', () => {
    expect(evaluate('5!')).toBe(120);
    expect(evaluate('3!^2')).toBe(36);
    expect(evaluate('2*3!')).toBe(12);
    expect(Number.isNaN(evaluate('2.5!'))).toBe(true);
  });
});
