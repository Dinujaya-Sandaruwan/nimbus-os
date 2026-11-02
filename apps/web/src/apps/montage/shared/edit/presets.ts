/**
 * Effect presets, as in Premiere: effects saved from a clip under a name,
 * settings, masks and keyframes, to apply to other clips later. How the
 * keyframes fit a clip of another length is the preset's type: scaled to
 * its length, or kept the same distance from its in or out point.
 */
import { newId } from '../model/create';
import { clipSourceSpan, findClip } from '../model/lookup';
import type { Clip, Effect, Id, Param, Sequence, TrackKind } from '../model/types';
import { cloneEffect } from './effects';
import { updateClips } from './sequence';

export type PresetType = 'scale' | 'anchor-in' | 'anchor-out';

export const PRESET_TYPES: readonly { id: PresetType; label: string }[] = [
  { id: 'scale', label: 'Scale' },
  { id: 'anchor-in', label: 'Anchor to In Point' },
  { id: 'anchor-out', label: 'Anchor to Out Point' },
];

export interface EffectPreset {
  id: Id;
  name: string;
  /** Whether it suits video clips or audio clips. */
  category: TrackKind;
  type: PresetType;
  /**
   * Keyframe times here are the clip's in (and out) taken away: seconds
   * after the in point, seconds from the out point, or the fraction of the
   * clip for a scaled preset.
   */
  effects: Effect[];
}

/** The source seconds a clip plays, which its keyframes are timed in. */
function span(clip: Clip, sequence: Sequence) {
  return { from: clip.sourceIn, to: clip.sourceIn + clipSourceSpan(clip, sequence) };
}

function retime(param: Param, fn: (time: number) => number): Param {
  return param.keyframes
    ? { ...param, keyframes: param.keyframes.map((k) => ({ ...k, time: fn(k.time) })) }
    : param;
}

/** The effect with every keyframe's time, its masks' too, passed through `fn`. */
function retimeEffect(effect: Effect, fn: (time: number) => number): Effect {
  return {
    ...effect,
    params: Object.fromEntries(
      Object.entries(effect.params).map(([key, param]) => [key, retime(param, fn)]),
    ),
    masks: effect.masks.map((mask) => ({
      ...mask,
      path: retime(mask.path, fn),
      feather: retime(mask.feather, fn),
      opacity: retime(mask.opacity, fn),
      expansion: retime(mask.expansion, fn),
    })),
  };
}

/** A preset of `effects` as they are on `clip`. */
export function makePreset(
  name: string,
  type: PresetType,
  category: TrackKind,
  effects: readonly Effect[],
  clip: Clip,
  sequence: Sequence,
): EffectPreset {
  const { from, to } = span(clip, sequence);
  const length = to - from || 1;
  const relative = (time: number) =>
    type === 'anchor-in' ? time - from : type === 'anchor-out' ? time - to : (time - from) / length;
  return {
    id: newId(),
    name,
    category,
    type,
    effects: effects.map((e) => retimeEffect(e, relative)),
  };
}

/** The preset's effects for `clip`: fresh ids, and keyframes fitted to it. */
export function presetEffects(preset: EffectPreset, clip: Clip, sequence: Sequence): Effect[] {
  const { from, to } = span(clip, sequence);
  const absolute = (time: number) =>
    preset.type === 'anchor-in'
      ? from + time
      : preset.type === 'anchor-out'
        ? to + time
        : from + time * (to - from);
  return preset.effects.map((e) => cloneEffect(retimeEffect(e, absolute)));
}

/**
 * Applies the preset to each clip of its kind: its Motion, Opacity and
 * other built-in settings replace the clip's, and its other effects go
 * after the ones the clip has. Unchanged if no clip could take it.
 */
export function applyPreset(
  sequence: Sequence,
  clipIds: readonly Id[],
  preset: EffectPreset,
): Sequence {
  const fitting = clipIds.filter((id) => findClip(sequence, id)?.track.kind === preset.category);
  if (!fitting.length) return sequence;
  return updateClips(sequence, fitting, (clip) => {
    const effects = presetEffects(preset, clip, sequence);
    const kept = clip.effects.map((e) => {
      const match = e.intrinsic && effects.find((p) => p.intrinsic && p.type === e.type);
      return match ? { ...match, id: e.id } : e;
    });
    return { ...clip, effects: [...kept, ...effects.filter((e) => !e.intrinsic)] };
  });
}
