import { describe, expect, it } from 'vitest';

import { autoMakeup, gateCurve } from './dynamics';

const at = (curve: Float32Array, level: number) =>
  curve[Math.round(((level + 1) / 2) * (curve.length - 1))] ?? NaN;

describe('gate curve', () => {
  it('shuts below the threshold and opens above it', () => {
    const curve = gateCurve(-40, false);
    expect(at(curve, 0.001)).toBe(0);
    expect(at(curve, 0.5)).toBe(1);
    expect(at(curve, -0.5)).toBe(1);
  });

  it('stays open when the gate is off', () => {
    expect(gateCurve(-40, true).every((g) => g === 1)).toBe(true);
  });
});

describe('compressor makeup', () => {
  it('matches the gain Web Audio adds by itself', () => {
    // 0.6 of what a -12 dB threshold at 20:1 takes off full scale.
    expect(autoMakeup(-12, 20)).toBeCloseTo(6.84, 6);
    expect(autoMakeup(-20, 1)).toBeCloseTo(0, 6);
  });
});
