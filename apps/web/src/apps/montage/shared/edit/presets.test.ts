import { describe, expect, it } from 'vitest';

import { createEffect } from '../model/create';
import { findClip } from '../model/lookup';
import type { Effect, Keyframe } from '../model/types';
import { applyPreset, makePreset, presetEffects, type PresetType } from './presets';
import { fixture } from './testing';

const key = (time: number, value: number): Keyframe => ({
  time,
  value,
  interpolation: 'linear',
  easeIn: 0,
  easeOut: 0,
});

/** A Gaussian Blur keyframed at 2.5 s and 3.5 s of the source. */
function blur(): Effect {
  const effect = createEffect('gaussian-blur', { blurriness: 0 });
  return {
    ...effect,
    params: {
      ...effect.params,
      blurriness: { value: 0, keyframes: [key(2.5, 0), key(3.5, 40)] },
    },
  };
}

const times = (effects: Effect[]) =>
  effects.flatMap((e) =>
    Object.values(e.params)
      .flatMap((p) => p.keyframes ?? [])
      .map((k) => k.time),
  );

describe('effect presets', () => {
  // At 30 fps, a plays source 2–4 s and b source 10–14 s.
  const setup = () => {
    const f = fixture();
    const a = f.clip('a', 0, 60, { sourceIn: 2 });
    const b = f.clip('b', 60, 120, { sourceIn: 10 });
    const music = f.clip('m', 0, 60, { kind: 'audio' });
    return { ...f, a, b, sequence: f.build([[a, b]], [[music]]), music };
  };

  it.each<[PresetType, number[], number[]]>([
    ['anchor-in', [0.5, 1.5], [10.5, 11.5]],
    ['anchor-out', [-1.5, -0.5], [12.5, 13.5]],
    ['scale', [0.25, 0.75], [11, 13]],
  ])('fits keyframes to another clip: %s', (type, saved, applied) => {
    const { a, b, sequence } = setup();
    const preset = makePreset('Blur in', type, 'video', [blur()], a, sequence);
    expect(times(preset.effects)).toEqual(saved);
    expect(times(presetEffects(preset, b, sequence))).toEqual(applied);
  });

  it('replaces built-in settings and adds the rest after the clip’s effects', () => {
    const { a, b, sequence } = setup();
    const motion = a.effects.find((e) => e.type === 'motion')!;
    const moved = {
      ...motion,
      params: { ...motion.params, scale: { value: 50, keyframes: null } },
    };
    const preset = makePreset('Small blur', 'scale', 'video', [moved, blur()], a, sequence);
    const next = applyPreset(sequence, [b.id], preset);
    const clip = findClip(next, b.id)!.clip;
    const bMotion = b.effects.find((e) => e.type === 'motion')!;
    expect(clip.effects.map((e) => e.type)).toEqual([
      ...b.effects.map((e) => e.type),
      'gaussian-blur',
    ]);
    const newMotion = clip.effects.find((e) => e.type === 'motion')!;
    expect(newMotion.id).toBe(bMotion.id);
    expect(newMotion.params.scale?.value).toBe(50);
    expect(clip.effects.at(-1)?.id).not.toBe(preset.effects[1]?.id);
  });

  it('leaves clips of the other kind alone', () => {
    const { a, music, sequence } = setup();
    const preset = makePreset('Blur', 'scale', 'video', [blur()], a, sequence);
    expect(applyPreset(sequence, [music.id], preset)).toBe(sequence);
  });
});
