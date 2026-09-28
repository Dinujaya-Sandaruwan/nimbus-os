import { describe, expect, it } from 'vitest';

import { putSequence } from '../edit/sequence';
import { fixture } from '../edit/testing';
import { findClip, getSequence } from '../model/lookup';
import { createMontageStore } from '../store/store';
import {
  DELETE_LAYER,
  deleteSelectedLayer,
  dragLayer,
  EDIT_TEXT,
  NEW_SHAPE,
  NEW_TEXT,
  newShapeLayer,
  newTextLayer,
  selectedLayerRef,
  typeText,
} from './graphics';

function setup() {
  const { project, clip, build } = fixture({ video: 1, audio: 1 });
  const sequence = build([[clip('a', 0, 300)]]);
  const store = createMontageStore(putSequence(project, sequence), null, 'Untitled');
  store.getState().openSequence(sequence.id);
  store.getState().updateView(sequence.id, { playhead: 30 });
  const now = () => getSequence(store.getState().project, sequence.id)!;
  const history = () => store.getState().history.entries.map((e) => e.label);
  const text = (clipId: string, effectId: string) =>
    findClip(now(), clipId)?.clip.effects.find((e) => e.id === effectId)?.params.text?.value;
  return { store, now, history, text };
}

describe('the Type tool', () => {
  it('types a new graphic at the playhead as one step, named as it’s typed', () => {
    const { store, now, history, text } = setup();
    const ref = newTextLayer(store, [200, 100], 'H');
    if (!ref) throw new Error('no layer');
    typeText(store, ref, 'Hi', { label: NEW_TEXT, amend: true, rename: true });
    typeText(store, ref, 'Hi\nthere', { label: NEW_TEXT, amend: true, rename: true });
    expect(history().slice(1)).toEqual([NEW_TEXT]);
    const clip = findClip(now(), ref.clipId)?.clip;
    expect(clip?.start).toBe(30);
    expect(clip?.name).toBe('Hi');
    expect(text(ref.clipId, ref.effectId)).toBe('Hi\nthere');
    expect(store.getState()).toMatchObject({ selectedClips: [ref.clipId], selectedLayer: ref });
  });

  it('adds text to the selected graphic, at the point on it', () => {
    const { store, now, history, text } = setup();
    const first = newTextLayer(store, [200, 100], 'One')!;
    const second = newTextLayer(store, [500, 300], 'Two')!;
    expect(second.clipId).toBe(first.clipId);
    const clip = findClip(now(), first.clipId)?.clip;
    const layer = clip?.effects.find((e) => e.id === second.effectId);
    expect(layer?.params.position?.value).toEqual([500, 300]);
    typeText(store, first, 'One!', { label: EDIT_TEXT, amend: false, rename: false });
    expect(text(first.clipId, first.effectId)).toBe('One!');
    expect(history().slice(1)).toEqual([NEW_TEXT, NEW_TEXT, EDIT_TEXT]);
  });
});

describe('the shape tools and dragging layers', () => {
  it('draws a shape filling the dragged box, on the selected graphic', () => {
    const { store, now, history } = setup();
    const text = newTextLayer(store, [960, 540], 'Title')!;
    const shape = newShapeLayer(store, 'ellipse', [300, 700], [100, 900])!;
    expect(shape.clipId).toBe(text.clipId);
    const layer = findClip(now(), shape.clipId)?.clip.effects.find((e) => e.id === shape.effectId);
    expect(layer?.type).toBe('graphic-shape');
    expect(
      Object.fromEntries(Object.entries(layer?.params ?? {}).map(([k, p]) => [k, p.value])),
    ).toMatchObject({ shape: 'ellipse', position: [200, 800], width: 200, height: 200 });
    expect(history().slice(1)).toEqual([NEW_TEXT, NEW_SHAPE]);
  });

  it('moves a layer as one step, however far it’s dragged', () => {
    const { store, now, history } = setup();
    const ref = newShapeLayer(store, 'rectangle', [0, 0], [100, 50])!;
    const move = dragLayer(store, ref, 'position', 'Position');
    move([60, 30]);
    move([70, 40]);
    const layer = findClip(now(), ref.clipId)?.clip.effects.find((e) => e.id === ref.effectId);
    expect(layer?.params.position?.value).toEqual([70, 40]);
    expect(history().slice(1)).toEqual([NEW_SHAPE, 'Change Position']);
  });
});

describe('deleting layers', () => {
  it('takes the picked layer off its graphic, and a new clip selection unpicks it', () => {
    const { store, now, history } = setup();
    const text = newTextLayer(store, [960, 540], 'Title')!;
    const shape = newShapeLayer(store, 'rectangle', [0, 0], [100, 50])!;
    expect(selectedLayerRef(store)).toEqual(shape);
    expect(deleteSelectedLayer(store)).toBe(true);
    const layers = findClip(now(), text.clipId)?.clip.effects.filter((e) =>
      e.type.startsWith('graphic'),
    );
    expect(layers?.map((e) => e.id)).toEqual([text.effectId]);
    expect(history().at(-1)).toBe(DELETE_LAYER);
    expect(deleteSelectedLayer(store)).toBe(false);

    store.getState().set({ selectedLayer: text });
    store.getState().set({ selectedClips: [text.clipId] });
    expect(selectedLayerRef(store)).toBeNull();
  });
});
