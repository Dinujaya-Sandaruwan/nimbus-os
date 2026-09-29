import { describe, expect, it } from 'vitest';

import { param } from '../model/create';
import { paramAt } from '../render/params';
import {
  adjacentKeyframe,
  moveKeyframes,
  removeKeyframes,
  setInfluence,
  setValue,
  shapeKeyframes,
  toggleAnimation,
  toggleKeyframe,
} from './keyframes';

describe('keyframes', () => {
  it('sets a still setting outright', () => {
    expect(setValue(param(10), 20, 3)).toEqual({ value: 20, keyframes: null });
  });

  it('keyframes an animated setting where the playhead is', () => {
    let p = toggleAnimation(param(0), 0);
    p = setValue(p, 100, 2);
    expect(p.keyframes?.map((k) => [k.time, k.value])).toEqual([
      [0, 0],
      [2, 100],
    ]);
    expect(paramAt(p, 1)).toBe(50);
    p = setValue(p, 80, 2);
    expect(p.keyframes).toHaveLength(2);
    expect(paramAt(p, 2)).toBe(80);
  });

  it('keeps the value at the playhead when animation is switched off', () => {
    const p = setValue(toggleAnimation(param(0), 0), 100, 2);
    expect(toggleAnimation(p, 1)).toEqual({ value: 50, keyframes: null });
  });

  it('adds and removes keyframes with one toggle', () => {
    let p = setValue(toggleAnimation(param(0), 0), 100, 2);
    p = toggleKeyframe(p, 1);
    expect(p.keyframes?.map((k) => k.value)).toEqual([0, 50, 100]);
    p = toggleKeyframe(p, 1);
    expect(p.keyframes?.map((k) => k.time)).toEqual([0, 2]);
  });

  it('leaves the last value behind when every keyframe goes', () => {
    const p = setValue(toggleAnimation(param(0), 0), 100, 2);
    expect(removeKeyframes(p, [0, 2])).toEqual({ value: 100, keyframes: [] });
  });

  it('moves keyframes, replacing ones they land on', () => {
    let p = setValue(toggleAnimation(param(0), 0), 100, 2);
    p = setValue(p, 50, 4);
    p = moveKeyframes(p, [4], -2);
    expect(p.keyframes?.map((k) => [k.time, k.value])).toEqual([
      [0, 0],
      [2, 50],
    ]);
  });

  it('eases and finds neighbouring keyframes', () => {
    const p = shapeKeyframes(setValue(toggleAnimation(param(0), 0), 100, 2), [0], 'ease-out');
    expect(p.keyframes?.[0]).toMatchObject({ interpolation: 'bezier', easeOut: 0.33 });
    expect(paramAt(p, 0.5)).toBeLessThan(25);
    expect(adjacentKeyframe(p, 1, 1)).toBe(2);
    expect(adjacentKeyframe(p, 1, -1)).toBe(0);
    expect(adjacentKeyframe(p, 2, 1)).toBeNull();
  });

  it('sets a keyframe’s Bezier influence on one side', () => {
    let p = setValue(toggleAnimation(param(0), 0), 100, 2);
    p = setInfluence(p, 0, 'out', 0.5);
    expect(p.keyframes?.[0]).toMatchObject({ interpolation: 'bezier', easeOut: 0.5, easeIn: 0 });
    p = setInfluence(p, 2, 'in', 3);
    expect(p.keyframes?.[1]).toMatchObject({ interpolation: 'bezier', easeIn: 1 });
    expect(setInfluence(p, 0, 'out', 0).keyframes?.[0]?.easeOut).toBe(0.01);
    expect(setInfluence(param(5), 0, 'in', 0.5)).toEqual(param(5));
  });
});
