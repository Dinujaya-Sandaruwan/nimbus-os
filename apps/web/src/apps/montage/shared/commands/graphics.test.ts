import { describe, expect, it } from 'vitest';

import { putSequence } from '../edit/sequence';
import { fixture } from '../edit/testing';
import { findClip, getSequence } from '../model/lookup';
import { createMontageStore } from '../store/store';
import { EDIT_TEXT, NEW_TEXT, newTextLayer, typeText } from './graphics';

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
