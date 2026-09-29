/**
 * Changing a clip's effects: applying and removing them, reordering,
 * turning them on and off, setting and keyframing their values, masks,
 * and copying them to other clips (Paste Attributes).
 */
import { setValue } from '../effects/keyframes';
import { effectDef, newEffect, paramDefault } from '../effects/registry';
import type { DefaultContext } from '../effects/types';
import { newId, param, sourceSize } from '../model/create';
import { findClip, getSource } from '../model/lookup';
import type { Clip, Effect, Id, Mask, Param, ParamValue, Project, Sequence } from '../model/types';
import { updateClips } from './sequence';

/** What a clip's effect defaults are worked out from: its picture and sequence sizes. */
export function effectContext(project: Project, sequence: Sequence, clip: Clip): DefaultContext {
  const item = getSource(project, clip.sourceId);
  const size = item ? sourceSize(item) : { width: sequence.width, height: sequence.height };
  return { ...size, sequenceWidth: sequence.width, sequenceHeight: sequence.height };
}

/**
 * Applies the effect to each clip on a track of its kind, after the
 * effects it has. Returns the sequence unchanged if none could take it.
 */
export function applyEffect(
  project: Project,
  sequence: Sequence,
  clipIds: readonly Id[],
  type: string,
): Sequence {
  const def = effectDef(type);
  if (!def || def.intrinsic) return sequence;
  const fitting = clipIds.filter((id) => findClip(sequence, id)?.track.kind === def.category);
  return updateClips(sequence, fitting, (clip) => {
    const effect = newEffect(type, effectContext(project, sequence, clip));
    return effect ? { ...clip, effects: [...clip.effects, effect] } : clip;
  });
}

function mapEffect(
  sequence: Sequence,
  clipId: Id,
  effectId: Id,
  fn: (effect: Effect) => Effect,
): Sequence {
  return updateClips(sequence, [clipId], (clip) => ({
    ...clip,
    effects: clip.effects.map((e) => (e.id === effectId ? fn(e) : e)),
  }));
}

/** Removes applied effects; Motion, Opacity and the audio ones stay. */
export function removeEffects(sequence: Sequence, clipId: Id, effectIds: readonly Id[]): Sequence {
  const set = new Set(effectIds);
  return updateClips(sequence, [clipId], (clip) => ({
    ...clip,
    effects: clip.effects.filter((e) => e.intrinsic || !set.has(e.id)),
  }));
}

/** Removes every applied effect from the clips (Remove Attributes). */
export function removeAllEffects(sequence: Sequence, clipIds: readonly Id[]): Sequence {
  return updateClips(sequence, clipIds, (clip) =>
    clip.effects.some((e) => !e.intrinsic)
      ? { ...clip, effects: clip.effects.filter((e) => e.intrinsic) }
      : clip,
  );
}

/**
 * Moves an applied effect to `index` among the applied effects, which run
 * top to bottom. Intrinsic effects keep their places.
 */
export function moveEffect(sequence: Sequence, clipId: Id, effectId: Id, index: number): Sequence {
  return updateClips(sequence, [clipId], (clip) => {
    const intrinsic = clip.effects.filter((e) => e.intrinsic);
    const applied = clip.effects.filter((e) => !e.intrinsic);
    const from = applied.findIndex((e) => e.id === effectId);
    const moving = applied[from];
    if (!moving) return clip;
    applied.splice(from, 1);
    applied.splice(Math.max(0, Math.min(applied.length, index)), 0, moving);
    return { ...clip, effects: [...intrinsic, ...applied] };
  });
}

export function setEffectEnabled(
  sequence: Sequence,
  clipId: Id,
  effectId: Id,
  enabled: boolean,
): Sequence {
  return mapEffect(sequence, clipId, effectId, (e) => ({ ...e, enabled }));
}

/** Changes one of an effect's params with `fn`, adding it with its default if missing. */
export function updateParam(
  sequence: Sequence,
  clipId: Id,
  effectId: Id,
  key: string,
  fallback: ParamValue,
  fn: (param: Param) => Param,
): Sequence {
  return mapEffect(sequence, clipId, effectId, (e) => ({
    ...e,
    params: { ...e.params, [key]: fn(e.params[key] ?? param(fallback)) },
  }));
}

/** Sets a param at `time` (clip source seconds), keyframing it there if it's animated. */
export function setParam(
  sequence: Sequence,
  clipId: Id,
  effectId: Id,
  key: string,
  value: ParamValue,
  time: number,
): Sequence {
  return updateParam(sequence, clipId, effectId, key, value, (p) => setValue(p, value, time));
}

/** Puts an effect's params back to their defaults, dropping keyframes; masks stay. */
export function resetEffect(
  project: Project,
  sequence: Sequence,
  clipId: Id,
  effectId: Id,
): Sequence {
  const clip = findClip(sequence, clipId)?.clip;
  if (!clip) return sequence;
  const context = effectContext(project, sequence, clip);
  return mapEffect(sequence, clipId, effectId, (e) => {
    const def = effectDef(e.type);
    if (!def) return e;
    const params = def.params.map((p) => [p.key, param(paramDefault(p, context))] as const);
    return { ...e, params: Object.fromEntries(params) };
  });
}

/**
 * A new mask on the effect: `path` when one was drawn (flat [x, y, …] clip
 * pixels), or else centred on the clip's picture, an ellipse or rectangle
 * a third its size, or a four-point path to reshape.
 */
export function createMask(
  shape: Mask['shape'],
  width: number,
  height: number,
  n: number,
  path?: readonly number[],
): Mask {
  const [x0, y0, x1, y1] = [width / 3, height / 3, (width * 2) / 3, (height * 2) / 3];
  return {
    id: newId(),
    name: `Mask (${String(n)})`,
    shape,
    path: param(path ? [...path] : [x0, y0, x1, y0, x1, y1, x0, y1]),
    feather: param(10),
    opacity: param(100),
    expansion: param(0),
    inverted: false,
  };
}

export function addMask(
  project: Project,
  sequence: Sequence,
  clipId: Id,
  effectId: Id,
  shape: Mask['shape'],
  path?: readonly number[],
): Sequence {
  const clip = findClip(sequence, clipId)?.clip;
  if (!clip) return sequence;
  const { width, height } = effectContext(project, sequence, clip);
  return mapEffect(sequence, clipId, effectId, (e) => ({
    ...e,
    masks: [...e.masks, createMask(shape, width, height, e.masks.length + 1, path)],
  }));
}

export function updateMask(
  sequence: Sequence,
  clipId: Id,
  effectId: Id,
  maskId: Id,
  fn: (mask: Mask) => Mask,
): Sequence {
  return mapEffect(sequence, clipId, effectId, (e) => ({
    ...e,
    masks: e.masks.map((m) => (m.id === maskId ? fn(m) : m)),
  }));
}

export function removeMask(sequence: Sequence, clipId: Id, effectId: Id, maskId: Id): Sequence {
  return mapEffect(sequence, clipId, effectId, (e) => ({
    ...e,
    masks: e.masks.filter((m) => m.id !== maskId),
  }));
}

/** An effect with fresh ids for itself and its masks, to paste elsewhere. */
export function cloneEffect(effect: Effect): Effect {
  return {
    ...effect,
    id: newId(),
    masks: effect.masks.map((m) => ({ ...m, id: newId() })),
  };
}

export interface PasteChoice {
  /** Intrinsic effects to take over, by type (e.g. 'motion', 'opacity', 'volume'). */
  intrinsic: readonly string[];
  /** Also paste the applied effects, after the ones each clip has. */
  effects: boolean;
}

/**
 * Paste Attributes: gives the clips on a track of the source's kind the
 * chosen intrinsic effects of `from` and, if asked, copies of its applied
 * effects.
 */
export function pasteAttributes(
  sequence: Sequence,
  from: Clip,
  kind: 'video' | 'audio',
  clipIds: readonly Id[],
  choice: PasteChoice,
): Sequence {
  const fitting = clipIds.filter(
    (id) => id !== from.id && findClip(sequence, id)?.track.kind === kind,
  );
  const intrinsic = new Map(
    from.effects
      .filter((e) => e.intrinsic && choice.intrinsic.includes(e.type))
      .map((e) => [e.type, e]),
  );
  const applied = choice.effects ? from.effects.filter((e) => !e.intrinsic) : [];
  return updateClips(sequence, fitting, (clip) => ({
    ...clip,
    effects: [
      ...clip.effects.map((e) => {
        const source = e.intrinsic ? intrinsic.get(e.type) : undefined;
        return source ? { ...cloneEffect(source), id: e.id } : e;
      }),
      ...applied.map(cloneEffect),
    ],
  }));
}
