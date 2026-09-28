import { describe, expect, it } from 'vitest';

import { findClip } from '../model/lookup';
import type { Clip, Sequence } from '../model/types';
import {
  addMask,
  applyEffect,
  moveEffect,
  pasteAttributes,
  removeAllEffects,
  removeEffects,
  resetEffect,
  setEffectEnabled,
  setParam,
} from './effects';
import { fixture } from './testing';

function clipOf(sequence: Sequence, id: string): Clip {
  const ref = findClip(sequence, id);
  if (!ref) throw new Error(`no clip ${id}`);
  return ref.clip;
}

const types = (clip: Clip) => clip.effects.map((e) => e.type);

describe('effect edits', () => {
  it('applies video effects to video clips only, after the ones they have', () => {
    const { project, clip, build } = fixture();
    const v = clip('v', 0, 30);
    const a = clip('a', 0, 30, { kind: 'audio' });
    let sequence = build([[v]], [[a]]);
    sequence = applyEffect(project, sequence, [v.id, a.id], 'gaussian-blur');
    sequence = applyEffect(project, sequence, [v.id], 'tint');
    expect(types(clipOf(sequence, v.id))).toEqual(['motion', 'opacity', 'gaussian-blur', 'tint']);
    expect(types(clipOf(sequence, a.id))).toEqual(['volume', 'channel-volume', 'panner']);
  });

  it('removes, reorders and turns off applied effects but never intrinsic ones', () => {
    const { project, clip, build } = fixture();
    const v = clip('v', 0, 30);
    let sequence = build([[v]]);
    for (const type of ['tint', 'invert', 'mosaic']) {
      sequence = applyEffect(project, sequence, [v.id], type);
    }
    const [motion, , tint, invert] = clipOf(sequence, v.id).effects;
    sequence = moveEffect(sequence, v.id, tint!.id, 2);
    expect(types(clipOf(sequence, v.id))).toEqual([
      'motion',
      'opacity',
      'invert',
      'mosaic',
      'tint',
    ]);
    sequence = setEffectEnabled(sequence, v.id, invert!.id, false);
    expect(clipOf(sequence, v.id).effects[2]!.enabled).toBe(false);
    sequence = removeEffects(sequence, v.id, [motion!.id, invert!.id]);
    expect(types(clipOf(sequence, v.id))).toEqual(['motion', 'opacity', 'mosaic', 'tint']);
    sequence = removeAllEffects(sequence, [v.id]);
    expect(types(clipOf(sequence, v.id))).toEqual(['motion', 'opacity']);
  });

  it('keyframes animated params and resets to defaults', () => {
    const { project, clip, build } = fixture();
    const v = clip('v', 0, 30);
    let sequence = applyEffect(project, build([[v]]), [v.id], 'gaussian-blur');
    const blur = clipOf(sequence, v.id).effects[2]!;
    sequence = setParam(sequence, v.id, blur.id, 'blurriness', 20, 0);
    expect(clipOf(sequence, v.id).effects[2]!.params.blurriness).toEqual({
      value: 20,
      keyframes: null,
    });
    sequence = resetEffect(project, sequence, v.id, blur.id);
    expect(clipOf(sequence, v.id).effects[2]!.params.blurriness!.value).toBe(0);
  });

  it('adds masks centred on the clip picture', () => {
    const { project, clip, build } = fixture();
    const v = clip('v', 0, 30);
    const sequence = build([[v]]);
    const opacity = clipOf(sequence, v.id).effects[1]!;
    const masked = addMask(project, sequence, v.id, opacity.id, 'ellipse');
    const mask = clipOf(masked, v.id).effects[1]!.masks[0]!;
    expect(mask.name).toBe('Mask (1)');
    expect(mask.path.value).toEqual([640, 360, 1280, 360, 1280, 720, 640, 720]);
  });

  it('pastes chosen attributes onto other clips of the same kind', () => {
    const { project, clip, build } = fixture();
    const a = clip('a', 0, 30);
    const b = clip('b', 30, 30);
    let sequence = applyEffect(project, build([[a, b]]), [a.id], 'tint');
    const motion = clipOf(sequence, a.id).effects[0]!;
    sequence = setParam(sequence, a.id, motion.id, 'scale', 50, 0);
    const from = clipOf(sequence, a.id);
    const pasted = pasteAttributes(sequence, from, 'video', [a.id, b.id], {
      intrinsic: ['motion'],
      effects: true,
    });
    const target = clipOf(pasted, b.id);
    expect(types(target)).toEqual(['motion', 'opacity', 'tint']);
    expect(target.effects[0]!.params.scale!.value).toBe(50);
    expect(target.effects[0]!.id).toBe(clipOf(sequence, b.id).effects[0]!.id);
    expect(target.effects[2]!.id).not.toBe(from.effects[2]!.id);
  });
});
