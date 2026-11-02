import { describe, expect, it } from 'vitest';

import type { Keyframe, Param } from '../model/types';
import { easeCurve, paramAt } from './params';

const key = (time: number, value: Keyframe['value'], rest: Partial<Keyframe> = {}): Keyframe => ({
  time,
  value,
  interpolation: 'linear',
  easeIn: 0,
  easeOut: 0,
  ...rest,
});

describe('paramAt', () => {
  it('holds the value of a setting without keyframes', () => {
    expect(paramAt({ value: 42, keyframes: null }, 3)).toBe(42);
  });

  it('interpolates numbers and points linearly between keyframes', () => {
    const scale: Param = { value: 100, keyframes: [key(1, 0), key(3, 100)] };
    expect(paramAt(scale, 0)).toBe(0);
    expect(paramAt(scale, 2)).toBe(50);
    expect(paramAt(scale, 5)).toBe(100);
    const position: Param = { value: [0, 0], keyframes: [key(0, [0, 10]), key(2, [100, 30])] };
    expect(paramAt(position, 1)).toEqual([50, 20]);
  });

  it('keeps a hold keyframe until the next one', () => {
    const opacity: Param = {
      value: 100,
      keyframes: [key(0, 0, { interpolation: 'hold' }), key(2, 100)],
    };
    expect(paramAt(opacity, 1.99)).toBe(0);
    expect(paramAt(opacity, 2)).toBe(100);
  });

  it('eases Bezier keyframes', () => {
    const eased: Param = {
      value: 0,
      keyframes: [
        key(0, 0, { interpolation: 'bezier', easeOut: 1 / 3 }),
        key(1, 100, { interpolation: 'bezier', easeIn: 1 / 3 }),
      ],
    };
    const early = paramAt(eased, 0.1) as number;
    expect(early).toBeLessThan(10);
    expect(paramAt(eased, 0.5)).toBeCloseTo(50, 3);
  });
});

describe('easeCurve', () => {
  it('is linear without influence', () => {
    expect(easeCurve(0.25, 0, 1)).toBeCloseTo(0.25, 3);
  });
});
