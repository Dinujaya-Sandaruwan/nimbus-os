/**
 * What the Type and shape tools do in the Program monitor: typing where
 * it's clicked makes a text layer and dragging draws a rectangle or
 * ellipse, on the selected graphic if one is showing or on a new graphic
 * at the playhead. Clicking text edits it, and dragging a layer moves it.
 */
import { removeEffects, setParam } from '../edit/effects';
import { addGraphic, addLayer, graphicName, type LayerSpec } from '../edit/graphics';
import { updateClips } from '../edit/sequence';
import { graphicsAt, selectedGraphic, toGraphic, type LayerRef } from '../graphics/scene';
import { findClip, getSequence } from '../model/lookup';
import type { ParamValue } from '../model/types';
import type { MontageStore } from '../store/store';
import { clipTime } from './effects';
import { active, commitEdit, commitSequence, dragEdit } from './sequence';

export const NEW_TEXT = 'New Text Layer';
export const EDIT_TEXT = 'Edit Text';
export const NEW_SHAPE = 'New Shape Layer';
export const DELETE_LAYER = 'Delete Layer';

/** A point to a tenth of a pixel, as Effect Controls shows it. */
const tidy = (point: [number, number]): [number, number] => [
  Math.round(point[0] * 10) / 10,
  Math.round(point[1] * 10) / 10,
];

/**
 * Adds a layer made by `build` from `points` (sequence pixels, given to it
 * in the graphic's own) as one History step called `label`, and selects
 * it. It goes on the selected graphic if one is showing, otherwise on a
 * new graphic at the playhead.
 */
function newLayer(
  store: MontageStore,
  label: string,
  points: [number, number][],
  build: (points: [number, number][]) => LayerSpec,
): LayerRef | null {
  const context = active(store);
  if (!context) return null;
  const { state, sequence, view } = context;
  const graphics = graphicsAt(state.project, sequence, view.playhead);
  const selected = selectedGraphic(graphics, state.selectedClips);
  const local = selected && points.map((p) => toGraphic(selected, p));
  if (selected && local?.every((p) => p !== null)) {
    const added = addLayer(state.project, sequence, selected.clip.id, build(local.map(tidy)));
    if (added) {
      const ref = { clipId: selected.clip.id, effectId: added.effectId };
      commitSequence(store, label, added.sequence, { selectedLayer: ref });
      return ref;
    }
  }
  // A new graphic is the sequence's size and unmoved, so its pixels are the sequence's.
  const made = addGraphic(
    state.project,
    sequence.id,
    view.playhead,
    [build(points.map(tidy))],
    state.currentBin,
  );
  const placed = made && getSequence(made.project, sequence.id);
  const effect = made && placed && findClip(placed, made.clipId)?.clip.effects.at(-1);
  if (!made || !effect) return null;
  const ref = { clipId: made.clipId, effectId: effect.id };
  state.commit(label, made.project);
  store.getState().set({ selectedClips: [made.clipId], selectedLayer: ref });
  return ref;
}

/** Starts a text layer at `at` (sequence pixels) holding `text`. */
export function newTextLayer(
  store: MontageStore,
  at: [number, number],
  text: string,
): LayerRef | null {
  return newLayer(store, NEW_TEXT, [at], ([position = at]) => ({
    type: 'graphic-text',
    values: { text, position },
  }));
}

/** Draws a rectangle or ellipse layer filling the box from `from` to `to` (sequence pixels). */
export function newShapeLayer(
  store: MontageStore,
  shape: 'rectangle' | 'ellipse',
  from: [number, number],
  to: [number, number],
): LayerRef | null {
  return newLayer(store, NEW_SHAPE, [from, to], ([a = from, b = to]) => ({
    type: 'graphic-shape',
    values: {
      shape,
      position: tidy([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]),
      width: Math.abs(b[0] - a[0]),
      height: Math.abs(b[1] - a[1]),
    },
  }));
}

/**
 * Starts dragging one of a layer's settings, set at the playhead: call the
 * result with each new value. The drag is one History step.
 */
export function dragLayer(store: MontageStore, ref: LayerRef, key: string, name: string) {
  const context = active(store);
  const found = context && findClip(context.sequence, ref.clipId);
  const time = context && found ? clipTime(found.clip, context.sequence, context.view.playhead) : 0;
  const edit = dragEdit(store, `Change ${name}`);
  return (value: ParamValue) => {
    edit((s) => setParam(s, ref.clipId, ref.effectId, key, value, time));
  };
}

/** The picked graphic layer, while its clip is selected. */
export function selectedLayerRef(store: MontageStore): LayerRef | null {
  const { selectedLayer, selectedClips } = store.getState();
  return selectedLayer && selectedClips.includes(selectedLayer.clipId) ? selectedLayer : null;
}

/** Takes a layer off its graphic; the graphic stays, as in Premiere. */
export function deleteLayer(store: MontageStore, ref: LayerRef): void {
  commitEdit(store, DELETE_LAYER, (s) => removeEffects(s, ref.clipId, [ref.effectId]));
  store.getState().set({ selectedLayer: null });
}

/** Deletes the picked layer, which Clear does before the clips; false if none is picked. */
export function deleteSelectedLayer(store: MontageStore): boolean {
  const ref = selectedLayerRef(store);
  if (!ref) return false;
  deleteLayer(store, ref);
  return true;
}

/**
 * Sets a text layer's words. `label` names the step, which `amend`
 * continues so a typing session is one step; `rename` names the clip
 * after its text, for a graphic the session made.
 */
export function typeText(
  store: MontageStore,
  ref: LayerRef,
  text: string,
  options: { label: string; amend: boolean; rename: boolean },
): void {
  const playhead = active(store)?.view.playhead ?? 0;
  commitEdit(
    store,
    options.label,
    (sequence) => {
      const found = findClip(sequence, ref.clipId);
      if (!found) return sequence;
      const time = clipTime(found.clip, sequence, playhead);
      const next = setParam(sequence, ref.clipId, ref.effectId, 'text', text, time);
      return options.rename
        ? updateClips(next, [ref.clipId], (c) => ({ ...c, name: graphicName(c, c.name) }))
        : next;
    },
    options.amend,
  );
}
