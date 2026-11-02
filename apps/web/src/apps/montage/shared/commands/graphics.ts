/**
 * What the Type and shape tools do in the Program monitor: typing where
 * it's clicked makes a text layer, dragging draws a rectangle or ellipse
 * and the Pen tool draws a path point by point, on the selected graphic if one is showing or on a new graphic
 * at the playhead. Clicking text edits it, and dragging a layer moves it.
 */
import { moveEffect, removeEffects, setEffectEnabled, setParam } from '../edit/effects';
import { addGraphic, addLayer, graphicName, type LayerSpec } from '../edit/graphics';
import { updateClips } from '../edit/sequence';
import {
  alignedPosition,
  clipLayers,
  graphicsAt,
  selectedGraphic,
  toGraphic,
  type Alignment,
  type LayerRef,
} from '../graphics/scene';
import { TEMPLATE_SIZE, templateLayers, type GraphicTemplate } from '../graphics/templates';
import { findClip, getSequence, getSource } from '../model/lookup';
import type { Id, ParamValue } from '../model/types';
import type { MontageStore } from '../store/store';
import { clipTime } from './effects';
import { active, commitEdit, commitSequence, dragEdit } from './sequence';

export const NEW_TEXT = 'New Text Layer';
export const EDIT_TEXT = 'Edit Text';
export const NEW_SHAPE = 'New Shape Layer';
export const DELETE_LAYER = 'Delete Layer';
export const MOVE_LAYER = 'Move Layer';
export const ADD_TEMPLATE = 'Add Graphic';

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
  // As big on screen in any sequence as the default 100 px is on an HD one.
  const sequence = active(store)?.sequence;
  const scale = sequence
    ? Math.min(sequence.width / TEMPLATE_SIZE.width, sequence.height / TEMPLATE_SIZE.height)
    : 1;
  const size = Math.round(100 * scale);
  return newLayer(store, NEW_TEXT, [at], ([position = at]) => ({
    type: 'graphic-text',
    values: { text, position, size },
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
 * A Pen-drawn shape's settings from its points in the graphic's pixels:
 * the box around them, and each point as a fraction of the box from its
 * middle, so moving and scaling the layer carry the path along.
 */
export function pathShape(points: readonly [number, number][]) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const width = Math.max(1, Math.round((right - left) * 10) / 10);
  const height = Math.max(1, Math.round((bottom - top) * 10) / 10);
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  const fraction = (value: number) => Math.round(value * 1e4) / 1e4;
  return {
    shape: 'path',
    position: tidy([x, y]),
    width,
    height,
    points: points.flatMap(([px, py]) => [fraction((px - x) / width), fraction((py - y) / height)]),
  };
}

/** Draws a closed path layer through `points` (sequence pixels), as the Pen tool does. */
export function newPathLayer(store: MontageStore, points: [number, number][]): LayerRef | null {
  if (points.length < 3) return null;
  return newLayer(store, NEW_SHAPE, points, (local) => ({
    type: 'graphic-shape',
    values: pathShape(local),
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

/** A layer's settings at the playhead, and the clip time they're set at; null if it's gone. */
function layerNow(store: MontageStore, ref: LayerRef) {
  const context = active(store);
  const found = context && findClip(context.sequence, ref.clipId);
  if (!context || !found) return null;
  const time = clipTime(found.clip, context.sequence, context.view.playhead);
  const layers = clipLayers(context.state.project, context.sequence, found.clip, time);
  const layer = layers.find((l) => l.effect.id === ref.effectId);
  const item = getSource(context.state.project, found.clip.sourceId);
  const frame = item?.kind === 'generated' ? item : context.sequence;
  return layer ? { layer, layers, time, frame } : null;
}

/** Sets one of a layer's settings at the playhead, keyframing it there if it's animated. */
export function setLayer(
  store: MontageStore,
  ref: LayerRef,
  key: string,
  name: string,
  value: ParamValue,
): void {
  const now = layerNow(store, ref);
  if (!now) return;
  commitEdit(store, `Change ${name}`, (s) =>
    setParam(s, ref.clipId, ref.effectId, key, value, now.time),
  );
}

/** Lines a layer up with an edge or the middle of its graphic, as Align and Transform does. */
export function alignLayer(store: MontageStore, ref: LayerRef, how: Alignment): void {
  const now = layerNow(store, ref);
  if (!now) return;
  const position = tidy(alignedPosition(now.layer.type, now.layer.values, now.frame, how));
  setLayer(store, ref, 'position', 'Position', position);
}

/** Shows or hides a layer, as the eye beside it does. */
export function showLayer(store: MontageStore, ref: LayerRef, shown: boolean): void {
  commitEdit(store, shown ? 'Show Layer' : 'Hide Layer', (s) =>
    setEffectEnabled(s, ref.clipId, ref.effectId, shown),
  );
}

/** Moves a layer one place up (in front) or down (behind) among its graphic's layers. */
export function moveLayer(store: MontageStore, ref: LayerRef, by: 1 | -1): void {
  const now = layerNow(store, ref);
  const context = active(store);
  const clip = context && findClip(context.sequence, ref.clipId)?.clip;
  if (!now || !clip) return;
  const at = now.layers.findIndex((l) => l.effect.id === ref.effectId);
  const past = now.layers[at + by];
  if (!past) return;
  // Layers are among the clip's applied effects, which may hold others too.
  const applied = clip.effects.filter((e) => !e.intrinsic);
  const index = applied.findIndex((e) => e.id === past.effect.id);
  commitEdit(store, MOVE_LAYER, (s) => moveEffect(s, ref.clipId, ref.effectId, index));
}

/** Adds a layer on top of a graphic clip and picks it, as the New Layer buttons do. */
export function addLayerTo(store: MontageStore, clipId: Id, spec: LayerSpec): LayerRef | null {
  const context = active(store);
  if (!context) return null;
  const added = addLayer(context.state.project, context.sequence, clipId, spec);
  if (!added) return null;
  const ref = { clipId, effectId: added.effectId };
  const label = spec.type === 'graphic-text' ? NEW_TEXT : NEW_SHAPE;
  commitSequence(store, label, added.sequence, { selectedClips: [clipId], selectedLayer: ref });
  return ref;
}

/**
 * Adds a graphic made from `template`, fitted to the sequence, and selects
 * it: at the playhead above the pictures there, or `at` a frame on a
 * track where it's dropped.
 */
export function addTemplate(
  store: MontageStore,
  template: GraphicTemplate,
  at?: { start: number; trackId: Id },
): Id | null {
  const context = active(store);
  if (!context) return null;
  const { state, sequence, view } = context;
  const made = addGraphic(
    state.project,
    sequence.id,
    at?.start ?? view.playhead,
    templateLayers(template, sequence),
    state.currentBin,
    template.name,
    template.seconds,
    at?.trackId,
  );
  if (!made) return null;
  state.commit(ADD_TEMPLATE, made.project);
  store.getState().set({ selectedClips: [made.clipId] });
  return made.clipId;
}
