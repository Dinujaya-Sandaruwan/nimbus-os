/**
 * What Effect Controls' buttons, fields and keyframes do. Each change is
 * one History step named as Premiere names it; dragging a value or a
 * keyframe keeps changing the same step until the pointer lets go.
 */
import { commitEdit, dragEdit } from '../../shared/commands/sequence';
import * as fx from '../../shared/edit/effects';
import {
  moveKeyframes,
  removeKeyframes,
  setInfluence,
  setValue,
  shapeKeyframes,
  toggleAnimation,
  toggleKeyframe,
  type KeyframeShape,
} from '../../shared/effects/keyframes';
import type { Id, Param, ParamValue, Sequence } from '../../shared/model/types';
import type { MontageStore } from '../../shared/store/store';

/** One setting: an effect's param, or a mask's when `maskId` is given. */
export interface ParamRef {
  clipId: Id;
  effectId: Id;
  key: string;
  maskId?: Id;
}

export { addMask } from '../../shared/commands/effects';

export type MaskKey = 'path' | 'feather' | 'opacity' | 'expansion';

function isMaskKey(key: string): key is MaskKey {
  return key === 'path' || key === 'feather' || key === 'opacity' || key === 'expansion';
}

/** Changes the setting `ref` points at with `fn`; params missing from the effect start at `fallback`. */
export function editParam(
  sequence: Sequence,
  ref: ParamRef,
  fallback: ParamValue,
  fn: (param: Param) => Param,
): Sequence {
  const { clipId, effectId, key, maskId } = ref;
  if (maskId === undefined) return fx.updateParam(sequence, clipId, effectId, key, fallback, fn);
  if (!isMaskKey(key)) return sequence;
  return fx.updateMask(sequence, clipId, effectId, maskId, (m) => ({ ...m, [key]: fn(m[key]) }));
}

/** Sets a setting at `time`, keyframing it there if it's animated. */
export function setParamValue(
  store: MontageStore,
  ref: ParamRef,
  name: string,
  fallback: ParamValue,
  value: ParamValue,
  time: number,
): void {
  commitEdit(store, `Change ${name}`, (s) =>
    editParam(s, ref, fallback, (p) => setValue(p, value, time)),
  );
}

/** Starts scrubbing a setting; call the result with each new value. */
export function dragParam(
  store: MontageStore,
  ref: ParamRef,
  name: string,
  fallback: ParamValue,
  time: number,
) {
  const edit = dragEdit(store, `Change ${name}`);
  return (value: ParamValue) => {
    edit((s) => editParam(s, ref, fallback, (p) => setValue(p, value, time)));
  };
}

export function toggleStopwatch(
  store: MontageStore,
  ref: ParamRef,
  name: string,
  fallback: ParamValue,
  time: number,
): void {
  commitEdit(store, `Toggle Animation for ${name}`, (s) =>
    editParam(s, ref, fallback, (p) => toggleAnimation(p, time)),
  );
}

export function toggleKey(
  store: MontageStore,
  ref: ParamRef,
  name: string,
  fallback: ParamValue,
  time: number,
): void {
  commitEdit(store, `Add/Remove Keyframe for ${name}`, (s) =>
    editParam(s, ref, fallback, (p) => toggleKeyframe(p, time)),
  );
}

export function removeKeys(
  store: MontageStore,
  ref: ParamRef,
  fallback: ParamValue,
  times: number[],
): void {
  commitEdit(store, 'Delete Keyframes', (s) =>
    editParam(s, ref, fallback, (p) => removeKeyframes(p, times)),
  );
}

export function shapeKeys(
  store: MontageStore,
  ref: ParamRef,
  fallback: ParamValue,
  times: number[],
  shape: KeyframeShape,
): void {
  commitEdit(store, 'Keyframe Interpolation', (s) =>
    editParam(s, ref, fallback, (p) => shapeKeyframes(p, times, shape)),
  );
}

/** Starts dragging keyframes; call the result with how far they've moved, in seconds. */
export function dragKeys(
  store: MontageStore,
  ref: ParamRef,
  fallback: ParamValue,
  times: number[],
) {
  const edit = dragEdit(store, 'Move Keyframes');
  return (by: number) => {
    edit((s) => editParam(s, ref, fallback, (p) => moveKeyframes(p, times, by)));
  };
}

/**
 * Starts dragging a Bezier keyframe's handle in the value graph; call the
 * result with each new influence, 0 to 1 of the way to its neighbour.
 */
export function dragInfluence(
  store: MontageStore,
  ref: ParamRef,
  fallback: ParamValue,
  time: number,
  side: 'in' | 'out',
) {
  const edit = dragEdit(store, 'Change Keyframe Influence');
  return (influence: number) => {
    edit((s) => editParam(s, ref, fallback, (p) => setInfluence(p, time, side, influence)));
  };
}

export function setEnabled(store: MontageStore, clipId: Id, effectId: Id, enabled: boolean): void {
  commitEdit(store, enabled ? 'Enable Effect' : 'Disable Effect', (s) =>
    fx.setEffectEnabled(s, clipId, effectId, enabled),
  );
}

export function removeEffect(store: MontageStore, clipId: Id, effectId: Id): void {
  commitEdit(store, 'Clear Effect', (s) => fx.removeEffects(s, clipId, [effectId]));
}

export function resetEffect(store: MontageStore, clipId: Id, effectId: Id): void {
  const project = store.getState().project;
  commitEdit(store, 'Reset Effect', (s) => fx.resetEffect(project, s, clipId, effectId));
}

export function moveEffect(store: MontageStore, clipId: Id, effectId: Id, index: number): void {
  commitEdit(store, 'Reorder Effects', (s) => fx.moveEffect(s, clipId, effectId, index));
}

export function removeMask(store: MontageStore, clipId: Id, effectId: Id, maskId: Id): void {
  commitEdit(store, 'Delete Mask', (s) => fx.removeMask(s, clipId, effectId, maskId));
  if (store.getState().selectedMask?.maskId === maskId)
    store.getState().set({ selectedMask: null });
}

/** Picks a mask, or none, for the Program monitor to outline; drawing a mask ends. */
export function selectMask(store: MontageStore, clipId: Id, effectId: Id, maskId: Id | null): void {
  store.getState().set({
    selectedMask: maskId ? { clipId, effectId, maskId } : null,
    drawingMask: null,
  });
}

/**
 * Create Free Draw Bezier: starts drawing a mask for the effect point by
 * point in the Program monitor, or stops when it's already being drawn.
 */
export function drawMask(store: MontageStore, clipId: Id, effectId: Id): void {
  const drawing = store.getState().drawingMask;
  const again = drawing?.clipId === clipId && drawing.effectId === effectId;
  store.getState().set({
    drawingMask: again ? null : { clipId, effectId },
    selectedMask: null,
  });
}

export function setInverted(
  store: MontageStore,
  clipId: Id,
  effectId: Id,
  maskId: Id,
  inverted: boolean,
): void {
  commitEdit(store, 'Invert Mask', (s) =>
    fx.updateMask(s, clipId, effectId, maskId, (m) => ({ ...m, inverted })),
  );
}
