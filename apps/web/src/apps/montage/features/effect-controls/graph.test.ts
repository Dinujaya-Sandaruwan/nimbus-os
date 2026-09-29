import { describe, expect, it } from 'vitest';

import { setInfluence, setValue, toggleAnimation } from '../../shared/effects/keyframes';
import { fixture } from '../../shared/edit/testing';
import { param } from '../../shared/model/create';
import {
  graphRange,
  influenceHandles,
  influenceTo,
  timeAtFraction,
  valueSamples,
  velocitySamples,
} from './graph';

/** A two-second clip with a setting going from 0 to 100 over it. */
function setup() {
  const { sequence, clip } = fixture();
  const c = clip('c', 0, 60);
  const p = setValue(toggleAnimation(param(0), 0), 100, 2);
  return { sequence, c, p };
}

describe('value and velocity graphs', () => {
  it('samples the value across the lane, and how fast it changes', () => {
    const { sequence, c, p } = setup();
    expect(timeAtFraction(c, sequence, 0.5)).toBeCloseTo(1);
    const samples = valueSamples(p, c, sequence, 4);
    expect(samples.map((s) => s.at)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(samples.map((s) => Math.round(s.value))).toEqual([0, 25, 50, 75, 100]);
    const velocity = velocitySamples(samples, c, sequence);
    expect(velocity).toHaveLength(4);
    expect(velocity[0]?.at).toBe(0.125);
    for (const v of velocity) expect(v.value).toBeCloseTo(50);
  });

  it('pads the range, and gives a flat curve room', () => {
    expect(graphRange([0, 50, 100])).toEqual([-10, 110]);
    expect(graphRange([5, 5])).toEqual([4, 6]);
    expect(graphRange([])).toEqual([-1, 1]);
  });

  it('places Bezier handles towards each neighbour, and reads influence back', () => {
    const { p } = setup();
    expect(influenceHandles(p.keyframes ?? [])).toEqual([]);
    const eased = setInfluence(setInfluence(p, 0, 'out', 0.5), 2, 'in', 0.25);
    const keys = eased.keyframes ?? [];
    const handles = influenceHandles(keys);
    expect(handles).toEqual([
      { time: 0, side: 'out', reach: 1, value: 0 },
      { time: 2, side: 'in', reach: 1.5, value: 100 },
    ]);
    expect(influenceTo(keys, handles[0]!, 1.5)).toBeCloseTo(0.75);
    expect(influenceTo(keys, handles[1]!, 1)).toBeCloseTo(0.5);
  });
});
