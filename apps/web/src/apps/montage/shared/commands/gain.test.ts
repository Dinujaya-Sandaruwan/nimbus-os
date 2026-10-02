import { describe, expect, it } from 'vitest';

import { putSequence } from '../edit/sequence';
import { fixture } from '../edit/testing';
import { getSequence } from '../model/lookup';
import { createMontageStore } from '../store/store';
import { applyGain, gainTargets } from './gain';

function setup() {
  const { project, clip, build } = fixture();
  const v = clip('v', 0, 30, { linkId: 'link' });
  const a = clip('a', 0, 30, { kind: 'audio', linkId: 'link' });
  const b = clip('b', 30, 30, { kind: 'audio' });
  const sequence = build([[v]], [[a, b]]);
  const store = createMontageStore(putSequence(project, sequence), null, 'Untitled');
  store.getState().openSequence(sequence.id);
  const now = () => getSequence(store.getState().project, sequence.id)!;
  return { store, now, sequence, v, a, b };
}

describe('audio gain commands', () => {
  it('acts on selected audio and the audio linked to selected video', () => {
    const { sequence, v, a, b } = setup();
    expect(gainTargets(sequence, [v.id]).map((r) => r.clip.id)).toEqual([a.id]);
    expect(gainTargets(sequence, [v.id, a.id, b.id]).map((r) => r.clip.id)).toEqual([a.id, b.id]);
  });

  it('changes gain as one History step', () => {
    const { store, now, v } = setup();
    store.getState().set({ selectedClips: [v.id] });
    applyGain(store, { mode: 'adjust', db: -6 }, new Map());
    expect(now().audioTracks[0]!.clips.map((c) => c.gain)).toEqual([-6, 0]);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Audio Gain');
  });
});
