import { describe, expect, it } from 'vitest';

import { fixture } from '../../shared/edit/testing';
import { sourceTime } from '../../shared/model/lookup';
import { frameAtFraction, frameOfTime, laneFraction, secondsPerFrame } from './lane';

describe('keyframe lane', () => {
  it('turns source times back into the frames showing them', () => {
    const { sequence, clip } = fixture();
    for (const extra of [{}, { speed: 2 }, { reversed: true }, { sourceIn: 3 }]) {
      const c = clip('c', 30, 60, extra);
      for (const frame of [30, 45, 89]) {
        expect(frameOfTime(c, sequence, sourceTime(c, sequence, frame))).toBeCloseTo(frame);
      }
    }
  });

  it('steps backwards through the source for reversed clips', () => {
    const { sequence, clip } = fixture();
    expect(secondsPerFrame(clip('c', 0, 30, { reversed: true }), sequence)).toBeCloseTo(-1 / 30);
  });

  it('maps frames across the lane and back, held to the clip', () => {
    const { clip } = fixture();
    const c = clip('c', 30, 60);
    expect(laneFraction(c, 60)).toBe(0.5);
    expect(frameAtFraction(c, 0.5)).toBe(60);
    expect(frameAtFraction(c, 2)).toBe(89);
    expect(frameAtFraction(c, -1)).toBe(30);
  });
});
