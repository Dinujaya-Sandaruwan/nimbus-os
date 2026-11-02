/**
 * Effect commands on the active sequence that the Effects panel, the
 * Timeline and the Effect Controls panel share: which clip's effects are
 * shown, applying effects and presets to clips, and dragging their settings
 * and masks.
 */
import { addMask as addEffectMask, applyEffect, setParam, updateMask } from '../edit/effects';
import { applyPreset } from '../edit/presets';
import { useEffectLibrary } from '../effects/library';
import { setValue } from '../effects/keyframes';
import { effectDef } from '../effects/registry';
import { findClip, linkedClips, sourceTime, clipEnd } from '../model/lookup';
import type { Clip, Id, Mask, ParamValue, Sequence } from '../model/types';
import type { MontageState, MontageStore } from '../store/store';
import { active, commitSequence, dragEdit, selectedClipIds, type Active } from './sequence';

/** The clips the Effect Controls panel shows: a video clip, its linked audio, or both. */
export interface ShownClips {
  sequence: Sequence;
  video: Clip | null;
  audio: Clip | null;
}

/**
 * Like Premiere, Effect Controls shows the first selected clip, together
 * with the clip linked to it on a track of the other kind when that's
 * selected too.
 */
export function shownClips(
  state: Pick<MontageState, 'selectedClips'>,
  sequence: Sequence | null,
): ShownClips | null {
  if (!sequence) return null;
  const refs = state.selectedClips
    .map((id) => findClip(sequence, id))
    .filter((ref) => ref !== null);
  const first = refs.find((ref) => ref.track.kind === 'video') ?? refs[0];
  if (!first) return null;
  const selected = new Set(state.selectedClips);
  const partner = linkedClips(sequence, first.clip).find(
    (ref) => ref.track.kind !== first.track.kind && selected.has(ref.clip.id),
  );
  const pick = (kind: 'video' | 'audio') =>
    first.track.kind === kind ? first.clip : partner?.track.kind === kind ? partner.clip : null;
  return { sequence, video: pick('video'), audio: pick('audio') };
}

/**
 * The playhead as a time in the clip's source, where Effect Controls sets
 * and keyframes values. Off the clip it's taken from the nearer end.
 */
export function clipTime(clip: Clip, sequence: Sequence, playhead: number): number {
  const frame = Math.min(clipEnd(clip) - 1, Math.max(clip.start, playhead));
  return sourceTime(clip, sequence, frame);
}

/** Applies an effect to the selected clips that can take it. */
export function applyToSelection(store: MontageStore, type: string): void {
  const context = active(store);
  const def = effectDef(type);
  if (!context || !def) return;
  const next = applyEffect(context.state.project, context.sequence, selectedClipIds(context), type);
  commitSequence(store, `Apply ${def.name}`, next);
}

/**
 * Applies an effect dropped on a clip: to every selected clip if it's one
 * of them, otherwise to it alone, which then becomes the selection.
 */
export function applyToClip(store: MontageStore, clipId: Id, type: string): void {
  const context = active(store);
  const def = effectDef(type);
  if (!context || !def) return;
  const ids = droppedOn(context, clipId);
  const next = applyEffect(context.state.project, context.sequence, ids, type);
  if (next === context.sequence) return;
  commitSequence(store, `Apply ${def.name}`, next, { selectedClips: ids });
}

/** The clips an effect dropped on `clipId` goes to: the selection if it's in it, else the clip alone. */
function droppedOn(context: Active, clipId: Id): Id[] {
  return context.state.selectedClips.includes(clipId) ? selectedClipIds(context) : [clipId];
}

const findPreset = (id: Id) => useEffectLibrary.getState().presets.find((p) => p.id === id);

/** Applies a saved preset to the selected clips of its kind. */
export function applyPresetToSelection(store: MontageStore, presetId: Id): void {
  const context = active(store);
  const preset = findPreset(presetId);
  if (!context || !preset) return;
  const next = applyPreset(context.sequence, selectedClipIds(context), preset);
  commitSequence(store, `Apply ${preset.name}`, next);
}

/** Applies a preset dropped on a clip, as {@link applyToClip} does an effect. */
export function applyPresetToClip(store: MontageStore, clipId: Id, presetId: Id): void {
  const context = active(store);
  const preset = findPreset(presetId);
  if (!context || !preset) return;
  const ids = droppedOn(context, clipId);
  const next = applyPreset(context.sequence, ids, preset);
  if (next === context.sequence) return;
  commitSequence(store, `Apply ${preset.name}`, next, { selectedClips: ids });
}

/**
 * Starts dragging some of a clip effect's settings, set (or keyframed) at
 * the playhead: call the result with each new set of values. The drag is
 * one History step.
 */
export function dragEffect(store: MontageStore, clipId: Id, effectId: Id, label: string) {
  const context = active(store);
  const found = context && findClip(context.sequence, clipId);
  const time = context && found ? clipTime(found.clip, context.sequence, context.view.playhead) : 0;
  const edit = dragEdit(store, label);
  return (values: Readonly<Record<string, ParamValue>>) => {
    edit((sequence) =>
      Object.entries(values).reduce(
        (next, [key, value]) => setParam(next, clipId, effectId, key, value, time),
        sequence,
      ),
    );
  };
}

/**
 * Starts reshaping one of a clip effect's masks: call the result with each
 * new path, as flat [x, y, …] clip pixels, set (or keyframed) at the
 * playhead. The drag is one History step.
 */
export function dragMaskPath(
  store: MontageStore,
  ref: { clipId: Id; effectId: Id; maskId: Id },
  label: string,
) {
  const context = active(store);
  const found = context && findClip(context.sequence, ref.clipId);
  const time = context && found ? clipTime(found.clip, context.sequence, context.view.playhead) : 0;
  const edit = dragEdit(store, label);
  return (path: readonly number[]) => {
    edit((sequence) =>
      updateMask(sequence, ref.clipId, ref.effectId, ref.maskId, (mask) => ({
        ...mask,
        path: setValue(mask.path, path, time),
      })),
    );
  };
}

/**
 * Adds a mask to a clip's effect, drawn along `path` (flat [x, y, …] clip
 * pixels) or in its default place, and picks it, so the Program monitor
 * shows it to reshape. Drawing a mask ends.
 */
export function addMask(
  store: MontageStore,
  clipId: Id,
  effectId: Id,
  shape: Mask['shape'],
  path?: readonly number[],
): void {
  const project = store.getState().project;
  const names = {
    ellipse: 'Create Ellipse Mask',
    rectangle: 'Create 4-point Polygon Mask',
    path: 'Create Free Draw Bezier Mask',
  };
  const context = active(store);
  if (!context) return;
  const next = addEffectMask(project, context.sequence, clipId, effectId, shape, path);
  const masks = findClip(next, clipId)?.clip.effects.find((e) => e.id === effectId)?.masks;
  const made = masks?.[masks.length - 1];
  commitSequence(
    store,
    names[shape],
    next,
    made ? { selectedMask: { clipId, effectId, maskId: made.id }, drawingMask: null } : {},
  );
}
