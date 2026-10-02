import { describe, expect, it } from 'vitest';

import { setValue, toggleAnimation } from '../effects/keyframes';
import { createEffect } from '../model/create';
import type { Clip, Sequence } from '../model/types';
import { pictureTime } from './remap';

const sequence = { rate: { num: 10, den: 1 } } as unknown as Sequence;

function clip(speed: number | [number, number], reversed = false): Clip {
  const effect = createEffect(
    'time-remap',
    { speed: typeof speed === 'number' ? speed : 100 },
    true,
  );
  const param = effect.params.speed;
  if (Array.isArray(speed) && param) {
    // From the first to the second value over the clip's first second of source.
    effect.params.speed = setValue(setValue(toggleAnimation(param, 5), speed[0], 5), speed[1], 6);
  }
  return {
    id: 'c',
    start: 100,
    duration: 20,
    sourceIn: 5,
    speed: 1,
    reversed,
    effects: [effect],
  } as unknown as Clip;
}

describe('pictureTime', () => {
  it('follows the clip when Speed is 100%', () => {
    expect(pictureTime(clip(100), sequence, 110)).toBeCloseTo(6);
  });

  it('plays a steady Speed faster or slower from the first frame', () => {
    expect(pictureTime(clip(200), sequence, 110)).toBeCloseTo(7);
    expect(pictureTime(clip(50), sequence, 110)).toBeCloseTo(5.5);
    expect(pictureTime(clip(0), sequence, 115)).toBeCloseTo(5);
  });

  it('adds up a ramp frame by frame', () => {
    // 100% ramping to 200% over ten frames: 0.1 s × (1 + 1.1 + … + 1.9).
    expect(pictureTime(clip([100, 200]), sequence, 110)).toBeCloseTo(1.45 + 5);
    // After the ramp it holds 200%.
    expect(pictureTime(clip([100, 200]), sequence, 115)).toBeCloseTo(1.45 + 5 + 1);
  });

  it('runs backwards through a reversed clip', () => {
    // The reversed clip starts on its last source frame, 6.9 s.
    expect(pictureTime(clip(200, true), sequence, 105)).toBeCloseTo(6.9 - 1);
  });
});
