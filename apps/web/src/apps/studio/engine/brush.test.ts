import { describe, expect, it } from 'vitest';

import { DEFAULT_DYNAMICS, DEFAULT_TIP, dabValue, smoothPoint, StrokeMask } from './brush';
import { rectMask } from './mask';

const hardTip = { ...DEFAULT_TIP, size: 10, hardness: 1 };
const mouse = { ...DEFAULT_DYNAMICS, pressureSize: false };

function stroke(width = 40, height = 40, tip = hardTip, dynamics = mouse): StrokeMask {
  return new StrokeMask(width, height, 0, 0, tip, dynamics);
}

describe('brush tips', () => {
  it('is solid inside, antialiased at the rim and empty outside', () => {
    expect(dabValue(0, 0, 5, hardTip, false)).toBe(1);
    const rim = dabValue(5, 0, 5, hardTip, false);
    expect(rim).toBeGreaterThan(0);
    expect(rim).toBeLessThan(1);
    expect(dabValue(6, 0, 5, hardTip, false)).toBe(0);
  });

  it('fades soft tips from the core', () => {
    const soft = { ...hardTip, hardness: 0 };
    expect(dabValue(1, 0, 5, soft, false)).toBeGreaterThan(dabValue(3, 0, 5, soft, false));
  });

  it('flattens and turns', () => {
    const flat = { ...hardTip, roundness: 0.5 };
    expect(dabValue(4, 0, 5, flat, false)).toBe(1);
    expect(dabValue(0, 4, 5, flat, false)).toBe(0);
    const turned = { ...flat, angle: 90 };
    expect(dabValue(0, 4, 5, turned, false)).toBe(1);
  });

  it('aliases for the pencil', () => {
    expect([0, 1]).toContain(dabValue(4.9, 0, 5, hardTip, true));
  });
});

describe('strokes', () => {
  it('lays dabs at the spacing along a line and tracks what changed', () => {
    const s = stroke();
    expect(s.lineTo({ x: 5, y: 20, pressure: 1 })).toBe(1);
    // 10px brush, 10% spacing: a dab every pixel.
    expect(s.lineTo({ x: 35, y: 20, pressure: 1 })).toBe(30);
    expect(s.data[20 * 40 + 20]).toBe(1);
    expect(s.data[5 * 40 + 20]).toBe(0);
    const dirty = s.takeDirty();
    expect(dirty?.x).toBeLessThanOrEqual(0);
    expect((dirty?.x ?? 0) + (dirty?.width ?? 0)).toBeGreaterThanOrEqual(40);
    expect(s.takeDirty()).toBeNull();
  });

  it('carries leftover distance between segments', () => {
    const wide = stroke(40, 40, { ...hardTip, spacing: 1 });
    wide.lineTo({ x: 0, y: 20, pressure: 1 });
    expect(wide.lineTo({ x: 6, y: 20, pressure: 1 })).toBe(0);
    expect(wide.lineTo({ x: 12, y: 20, pressure: 1 })).toBe(1);
  });

  it('builds up with low flow and scales with pressure', () => {
    const light = stroke(40, 40, hardTip, { ...mouse, flow: 0.5 });
    light.dab({ x: 20, y: 20, pressure: 1 });
    expect(light.data[20 * 40 + 20]).toBeCloseTo(0.5);
    light.dab({ x: 20, y: 20, pressure: 1 });
    expect(light.data[20 * 40 + 20]).toBeCloseTo(0.75);
    const pressed = stroke(40, 40, hardTip, DEFAULT_DYNAMICS);
    pressed.dab({ x: 20, y: 20, pressure: 0.2 });
    expect(pressed.data[20 * 40 + 24]).toBe(0);
  });

  it('stays inside the selection', () => {
    const selection = rectMask(40, 40, { x: 0, y: 0, width: 20, height: 40 });
    const s = new StrokeMask(40, 40, 0, 0, hardTip, mouse, selection);
    s.dab({ x: 20, y: 20, pressure: 1 });
    expect(s.data[20 * 40 + 18]).toBe(1);
    expect(s.data[20 * 40 + 22]).toBe(0);
  });

  it('smooths toward the pointer', () => {
    const p = smoothPoint({ x: 0, y: 0, pressure: 1 }, { x: 10, y: 0, pressure: 1 }, 0.5);
    expect(p.x).toBe(5);
  });
});
