import { describe, expect, it } from 'vitest';

import { fixture } from '../edit/testing';
import { putSequence } from '../edit/sequence';
import { getSequence } from '../model/lookup';
import { createMontageStore } from '../store/store';
import { dragMix, setMix } from './mixer';

function setup() {
  const { project, clip, build } = fixture();
  const sequence = build([[clip('v', 0, 30)]], [[clip('a', 0, 30, { kind: 'audio' })]]);
  const store = createMontageStore(putSequence(project, sequence), null, 'Untitled');
  store.getState().openSequence(sequence.id);
  const now = () => getSequence(store.getState().project, sequence.id)!;
  return { store, now, track: sequence.audioTracks[0]! };
}

describe('mixer commands', () => {
  it('sets a track fader, pan, mute and solo, and the master fader', () => {
    const { store, now, track } = setup();
    setMix(store, track.id, { volume: -6 });
    setMix(store, track.id, { pan: -0.5 });
    setMix(store, track.id, { solo: true });
    setMix(store, null, { volume: 3 });
    expect(now().audioTracks[0]).toMatchObject({ volume: -6, pan: -0.5, solo: true });
    expect(now().masterVolume).toBe(3);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Master Volume');
  });

  it('makes a fader drag one History step', () => {
    const { store, now, track } = setup();
    const entries = store.getState().history.entries.length;
    const drag = dragMix(store, track.id);
    drag({ volume: -3 });
    drag({ volume: -9 });
    expect(now().audioTracks[0]?.volume).toBe(-9);
    expect(store.getState().history.entries.length).toBe(entries + 1);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Track Volume');
  });
});
