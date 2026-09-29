import { describe, expect, it } from 'vitest';

import { fixture } from '../../shared/edit/testing';
import type { Param } from '../../shared/model/types';
import {
  bandDb,
  bandFraction,
  bandSpace,
  moveKey,
  OPACITY_SCALE,
  raise,
  segmentKeys,
  VOLUME_SCALE,
} from './band';

const key = (time: number, value: number) => ({
  time,
  value,
  interpolation: 'linear' as const,
  easeIn: 0,
  easeOut: 0,
});

const animated: Param = { value: 0, keyframes: [key(1, 0), key(2, -6), key(3, 0)] };

describe('volume rubber band', () => {
  it('puts +6 dB at the top and reads heights back as levels', () => {
    expect(bandFraction(6)).toBe(1);
    expect(bandFraction(-96)).toBe(0);
    expect(bandFraction(0)).toBeCloseTo(Math.SQRT1_2, 2);
    for (const db of [-40, -12, -3, 0, 4.5]) expect(bandDb(bandFraction(db))).toBeCloseTo(db, 1);
    expect(bandDb(0)).toBe(-96);
  });

  it('runs Opacity straight from 0% to 100%', () => {
    expect(OPACITY_SCALE.fraction(50)).toBe(0.5);
    expect(OPACITY_SCALE.value(0.256)).toBe(25.6);
    expect(OPACITY_SCALE.clamp(140)).toBe(100);
    expect(OPACITY_SCALE.format(33.33)).toBe('33.3%');
    expect(raise({ value: 90, keyframes: null }, [], 25, OPACITY_SCALE).value).toBe(100);
  });

  it('maps clip pixels to source seconds, reversed clips too', () => {
    const { sequence, clip } = fixture();
    const forward = bandSpace(clip('a', 0, 30, { sourceIn: 2 }), sequence, 10);
    expect(forward.timeAt(0)).toBe(2);
    expect(forward.timeAt(300)).toBeCloseTo(3);
    expect(forward.xOf(2.5)).toBeCloseTo(150);
    const back = bandSpace(clip('b', 0, 30, { sourceIn: 2, reversed: true }), sequence, 10);
    expect(back.timeAt(0)).toBeCloseTo(3 - 1 / 30);
    expect(back.xOf(back.timeAt(120))).toBeCloseTo(120);
  });

  it('raises the keyframes either side of where the band is dragged', () => {
    expect(segmentKeys(animated, 1.5)).toEqual([1, 2]);
    expect(segmentKeys(animated, 0.5)).toEqual([1]);
    expect(segmentKeys(animated, 4)).toEqual([3]);
    expect(segmentKeys({ value: 0, keyframes: null }, 1)).toEqual([]);
    const raised = raise(animated, [1, 2], 3, VOLUME_SCALE);
    expect(raised.keyframes?.map((k) => k.value)).toEqual([3, -3, 0]);
    expect(raise({ value: 4, keyframes: null }, [], 5, VOLUME_SCALE).value).toBe(6);
  });

  it('moves a keyframe no further than its neighbours', () => {
    const moved = moveKey(animated, 2, 5, -9, [0, 10], VOLUME_SCALE);
    expect(moved.time).toBeCloseTo(2.999);
    expect(moved.param.keyframes?.[1]).toMatchObject({ value: -9 });
    expect(moveKey(animated, 1, -4, 0, [0, 10], VOLUME_SCALE).time).toBe(0);
  });
});
