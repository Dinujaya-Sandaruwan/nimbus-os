import { describe, expect, it } from 'vitest';

import { fixture } from '../edit/testing';
import { addMask } from '../edit/effects';
import { putSequence } from '../edit/sequence';
import { findClip, getSequence } from '../model/lookup';
import { createMontageStore } from '../store/store';
import { applyToClip, clipTime, dragMaskPath, shownClips } from './effects';

function setup() {
  const { project, clip, build } = fixture();
  const v = clip('v', 0, 30, { linkId: 'link' });
  const a = clip('a', 0, 30, { kind: 'audio', linkId: 'link' });
  const w = clip('w', 30, 30);
  const sequence = build([[v, w]], [[a]]);
  const store = createMontageStore(putSequence(project, sequence), null, 'Untitled');
  store.getState().openSequence(sequence.id);
  return { store, sequence, v, a, w };
}

describe('effect commands', () => {
  it('shows the first selected video clip with its selected linked audio', () => {
    const { store, sequence, v, a } = setup();
    store.getState().set({ selectedClips: [a.id, v.id] });
    const shown = shownClips(store.getState(), sequence);
    expect(shown?.video?.id).toBe(v.id);
    expect(shown?.audio?.id).toBe(a.id);
    store.getState().set({ selectedClips: [a.id] });
    expect(shownClips(store.getState(), sequence)?.video).toBeNull();
  });

  it('applies a dropped effect to the selection when dropped on part of it', () => {
    const { store, sequence, v, w } = setup();
    store.getState().set({ selectedClips: [v.id, w.id] });
    applyToClip(store, w.id, 'tint');
    const after = getSequence(store.getState().project, sequence.id)!;
    for (const id of [v.id, w.id]) {
      expect(findClip(after, id)?.clip.effects.map((e) => e.type)).toContain('tint');
    }
    expect(store.getState().history.entries.at(-1)?.label).toBe('Apply Tint');
  });

  it('applies a dropped effect to an unselected clip alone and selects it', () => {
    const { store, sequence, v, w } = setup();
    store.getState().set({ selectedClips: [v.id] });
    applyToClip(store, w.id, 'invert');
    const after = getSequence(store.getState().project, sequence.id)!;
    expect(findClip(after, v.id)?.clip.effects.map((e) => e.type)).not.toContain('invert');
    expect(store.getState().selectedClips).toEqual([w.id]);
  });

  it('reshapes a mask in one History step', () => {
    const { store, sequence, v } = setup();
    const opacity = v.effects.find((e) => e.type === 'opacity')!.id;
    const withMask = addMask(store.getState().project, sequence, v.id, opacity, 'path');
    store.getState().commit('Mask', putSequence(store.getState().project, withMask));
    const maskOf = () =>
      findClip(getSequence(store.getState().project, sequence.id)!, v.id)!.clip.effects.find(
        (e) => e.id === opacity,
      )!.masks[0]!;
    const steps = store.getState().history.entries.length;
    const drag = dragMaskPath(
      store,
      { clipId: v.id, effectId: opacity, maskId: maskOf().id },
      'Change Mask Path',
    );
    drag([0, 0, 10, 0, 10, 10]);
    drag([0, 0, 20, 0, 20, 20]);
    expect(maskOf().path.value).toEqual([0, 0, 20, 0, 20, 20]);
    expect(store.getState().history.entries.length).toBe(steps + 1);
  });

  it('reads the playhead as source time, held to the clip', () => {
    const { sequence, w } = setup();
    expect(clipTime(w, sequence, 45)).toBeCloseTo(0.5);
    expect(clipTime(w, sequence, 0)).toBe(0);
  });
});
