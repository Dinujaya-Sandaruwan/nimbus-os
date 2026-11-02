import { describe, expect, it } from 'vitest';

import { putSequence } from '../../shared/edit/sequence';
import { fixture } from '../../shared/edit/testing';
import { findClip, getSequence } from '../../shared/model/lookup';
import { createMontageStore } from '../../shared/store/store';
import { addMask, drawMask, removeMask, selectMask } from './actions';

function setup() {
  const { project, clip, build } = fixture();
  const v = clip('v', 0, 30);
  const sequence = build([[v]], []);
  const store = createMontageStore(putSequence(project, sequence), null, 'Untitled');
  store.getState().openSequence(sequence.id);
  store.getState().set({ selectedClips: [v.id] });
  const opacity = v.effects.find((e) => e.type === 'opacity')!;
  const masks = () =>
    findClip(getSequence(store.getState().project, sequence.id)!, v.id)!.clip.effects.find(
      (e) => e.id === opacity.id,
    )!.masks;
  return { store, v, opacity, masks };
}

describe('mask actions', () => {
  it('picks a new mask for the Program monitor, and drops it when it goes', () => {
    const { store, v, opacity, masks } = setup();
    addMask(store, v.id, opacity.id, 'ellipse');
    const [mask] = masks();
    expect(store.getState().selectedMask).toEqual({
      clipId: v.id,
      effectId: opacity.id,
      maskId: mask?.id,
    });
    removeMask(store, v.id, opacity.id, mask!.id);
    expect(store.getState().selectedMask).toBeNull();
  });

  it('forgets the picked mask when the clip selection changes', () => {
    const { store, v, opacity, masks } = setup();
    addMask(store, v.id, opacity.id, 'rectangle');
    selectMask(store, v.id, opacity.id, null);
    expect(store.getState().selectedMask).toBeNull();
    selectMask(store, v.id, opacity.id, masks()[0]!.id);
    store.getState().set({ selectedClips: [] });
    expect(store.getState().selectedMask).toBeNull();
  });

  it('draws a mask until it is made, turned off or the selection changes', () => {
    const { store, v, opacity, masks } = setup();
    const drawing = { clipId: v.id, effectId: opacity.id };
    drawMask(store, v.id, opacity.id);
    expect(store.getState().drawingMask).toEqual(drawing);
    drawMask(store, v.id, opacity.id);
    expect(store.getState().drawingMask).toBeNull();
    drawMask(store, v.id, opacity.id);
    addMask(store, v.id, opacity.id, 'path', [0, 0, 100, 0, 50, 80]);
    expect(store.getState().drawingMask).toBeNull();
    expect(masks()[0]?.path.value).toEqual([0, 0, 100, 0, 50, 80]);
    expect(store.getState().selectedMask?.maskId).toBe(masks()[0]?.id);
    drawMask(store, v.id, opacity.id);
    expect(store.getState().selectedMask).toBeNull();
    store.getState().set({ selectedClips: [] });
    expect(store.getState().drawingMask).toBeNull();
  });
});
