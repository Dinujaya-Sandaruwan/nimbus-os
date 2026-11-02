import { describe, expect, it } from 'vitest';

import {
  allTransitions,
  DEFAULT_TRANSITION,
  newTransition,
  transitionDef,
  transitionValues,
} from './registry';

const CONTEXT = { width: 1920, height: 1080, sequenceWidth: 1920, sequenceHeight: 1080 };

describe('transitions', () => {
  it('gives every video transition a shader and every audio one its gains', () => {
    for (const def of allTransitions()) {
      if (def.category === 'video') expect(def.shader, def.type).toBeTruthy();
      else expect(def.gains, def.type).toBeTruthy();
    }
    expect(transitionDef(DEFAULT_TRANSITION.video)?.category).toBe('video');
    expect(transitionDef(DEFAULT_TRANSITION.audio)?.category).toBe('audio');
  });

  it('fades audio fully from one side to the other', () => {
    for (const def of allTransitions().filter((d) => d.gains)) {
      const gains = def.gains!;
      expect(gains(0)[0], def.type).toBeCloseTo(1);
      expect(gains(0)[1], def.type).toBeCloseTo(0);
      expect(gains(1)[0], def.type).toBeCloseTo(0);
      expect(gains(1)[1], def.type).toBeCloseTo(1);
    }
    const [out, into] = transitionDef('constant-power')!.gains!(0.5);
    expect(out * out + into * into).toBeCloseTo(1);
  });

  it('makes transitions with their default settings', () => {
    const iris = newTransition('iris-round', 30, 15, CONTEXT)!;
    expect(iris).toMatchObject({ type: 'iris-round', duration: 30, offset: 15, reversed: false });
    expect(iris.params.center).toEqual([960, 540]);
    expect(newTransition('nope', 30, 15, CONTEXT)).toBeNull();
    expect(transitionValues({ ...iris, params: {} }, CONTEXT).feather).toBe(0);
  });
});
