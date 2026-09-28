/**
 * What the Type tool does in the Program monitor: typing where it's
 * clicked makes a text layer, on the selected graphic if one is showing
 * or on a new graphic at the playhead, and clicking text edits it.
 */
import { setParam } from '../edit/effects';
import { addGraphic, addLayer, graphicName } from '../edit/graphics';
import { updateClips } from '../edit/sequence';
import { graphicsAt, selectedGraphic, toGraphic, type LayerRef } from '../graphics/scene';
import { findClip, getSequence } from '../model/lookup';
import type { MontageStore } from '../store/store';
import { clipTime } from './effects';
import { active, commitEdit, commitSequence } from './sequence';

export const NEW_TEXT = 'New Text Layer';
export const EDIT_TEXT = 'Edit Text';

/** A point to a tenth of a pixel, as Effect Controls shows it. */
const tidy = (point: [number, number]): [number, number] => [
  Math.round(point[0] * 10) / 10,
  Math.round(point[1] * 10) / 10,
];

/**
 * Starts a text layer at `at` (sequence pixels) holding `text`, as one
 * History step called New Text Layer, and selects it.
 */
export function newTextLayer(
  store: MontageStore,
  at: [number, number],
  text: string,
): LayerRef | null {
  const context = active(store);
  if (!context) return null;
  const { state, sequence, view } = context;
  const graphics = graphicsAt(state.project, sequence, view.playhead);
  const selected = selectedGraphic(graphics, state.selectedClips);
  const onGraphic = selected && toGraphic(selected, at);
  const position = onGraphic && tidy(onGraphic);
  if (selected && position) {
    const added = addLayer(state.project, sequence, selected.clip.id, {
      type: 'graphic-text',
      values: { text, position },
    });
    if (added) {
      const ref = { clipId: selected.clip.id, effectId: added.effectId };
      commitSequence(store, NEW_TEXT, added.sequence, { selectedLayer: ref });
      return ref;
    }
  }
  const made = addGraphic(
    state.project,
    sequence.id,
    view.playhead,
    [{ type: 'graphic-text', values: { text, position: tidy(at) } }],
    state.currentBin,
  );
  const placed = made && getSequence(made.project, sequence.id);
  const effect = made && placed && findClip(placed, made.clipId)?.clip.effects.at(-1);
  if (!made || !effect) return null;
  const ref = { clipId: made.clipId, effectId: effect.id };
  state.commit(NEW_TEXT, made.project);
  store.getState().set({ selectedClips: [made.clipId], selectedLayer: ref });
  return ref;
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
