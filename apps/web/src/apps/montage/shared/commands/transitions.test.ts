import { describe, expect, it } from 'vitest';

import { fixture } from '../edit/testing';
import { putSequence } from '../edit/sequence';
import { findClip, getSequence } from '../model/lookup';
import { createMontageStore } from '../store/store';
import {
  applyDefaultAtPlayhead,
  applyDefaultToSelection,
  dragDuration,
  dropTransition,
  removeSelectedTransition,
  replaceTransition,
  selectedTransitionRef,
  setDefaultTransition,
} from './transitions';

function setup() {
  const { project, clip, build } = fixture();
  const v = clip('v', 0, 30, { linkId: 'link' });
  const w = clip('w', 30, 30);
  const a = clip('a', 0, 30, { kind: 'audio', linkId: 'link' });
  const b = clip('b', 30, 30, { kind: 'audio' });
  const sequence = build([[v, w]], [[a, b]]);
  const store = createMontageStore(putSequence(project, sequence), null, 'Untitled');
  store.getState().openSequence(sequence.id);
  const now = () => getSequence(store.getState().project, sequence.id)!;
  return { store, sequence, now, v, w, a, b };
}

describe('transition commands', () => {
  it('applies the default video or audio transition at the cut under the playhead', () => {
    const { store, sequence, now, w, b } = setup();
    store.getState().updateView(sequence.id, { playhead: 30 });
    applyDefaultAtPlayhead(store, 'video');
    expect(findClip(now(), w.id)?.clip.transitionIn?.type).toBe('cross-dissolve');
    expect(findClip(now(), b.id)?.clip.transitionIn).toBeNull();
    setDefaultTransition(store, 'exponential-fade');
    applyDefaultAtPlayhead(store, 'audio');
    expect(findClip(now(), b.id)?.clip.transitionIn?.type).toBe('exponential-fade');
    expect(store.getState().history.entries.at(-1)?.label).toBe('Apply Audio Transition');
  });

  it('puts both defaults on the ends of selected clips', () => {
    const { store, now, v, a } = setup();
    store.getState().set({ selectedClips: [v.id, a.id] });
    applyDefaultToSelection(store);
    const clips = [findClip(now(), v.id)?.clip, findClip(now(), a.id)?.clip];
    for (const clip of clips) {
      expect(clip?.transitionIn).not.toBeNull();
    }
  });

  it('selects a dropped transition, then drags, replaces and deletes it', () => {
    const { store, now, v, w } = setup();
    store.getState().set({ selectedClips: [v.id] });
    dropTransition(store, { clipId: v.id, side: 'out' }, 'iris-round');
    expect(store.getState().selectedClips).toEqual([]);
    const placed = selectedTransitionRef(store);
    expect(placed?.clip.id).toBe(w.id);
    expect(placed?.transition).toMatchObject({ type: 'iris-round', duration: 30, offset: 15 });

    const entries = store.getState().history.entries.length;
    const drag = dragDuration(store, placed!.transition.id);
    drag(20);
    drag(10);
    expect(store.getState().history.entries.length).toBe(entries + 1);
    expect(selectedTransitionRef(store)?.transition.duration).toBe(10);

    replaceTransition(store, placed!.transition.id, 'push');
    expect(selectedTransitionRef(store)?.transition).toMatchObject({ type: 'push', duration: 10 });

    expect(removeSelectedTransition(store)).toBe(true);
    expect(findClip(now(), w.id)?.clip.transitionIn).toBeNull();
    expect(store.getState().selectedTransition).toBeNull();
  });

  it('drops the selected transition when clips are selected', () => {
    const { store, v } = setup();
    store.getState().set({ selectedTransition: 'x' });
    store.getState().set({ selectedClips: [v.id] });
    expect(store.getState().selectedTransition).toBeNull();
  });
});
