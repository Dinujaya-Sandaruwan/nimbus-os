import { describe, expect, it } from 'vitest';

import { DEFAULT_DUCKING } from '../edit/ducking';
import { putSequence } from '../edit/sequence';
import { fixture } from '../edit/testing';
import { POWER_RATE } from '../media/loudness';
import { getSequence } from '../model/lookup';
import { createMontageStore } from '../store/store';
import {
  autoMatch,
  clipLoudness,
  duckTargets,
  generateDucking,
  levelFrom,
  tagSound,
} from './sound';

function setup() {
  const { project, clip, build } = fixture();
  const v = clip('v', 0, 30, { linkId: 'link' });
  const voice = clip('voice', 60, 60, { kind: 'audio', linkId: 'link', soundType: 'dialogue' });
  const music = clip('music', 0, 300, { kind: 'audio', soundType: 'music' });
  const sequence = build([[v]], [[voice], [music]]);
  const store = createMontageStore(putSequence(project, sequence), null, 'Untitled');
  store.getState().openSequence(sequence.id);
  const now = () => getSequence(store.getState().project, sequence.id)!;
  const label = () => store.getState().history.entries.at(-1)?.label;
  return { store, now, label, sequence, v, voice, music };
}

/** Power for a whole file at a steady loudness: -0.691 + 10 log10(p) LUFS. */
const steady = (lufs: number, seconds = 10) =>
  new Float32Array(seconds * POWER_RATE).fill(10 ** ((lufs + 0.691) / 10));

describe('essential sound commands', () => {
  it('tags the selected audio and the audio linked to selected video', () => {
    const { store, now, label, v, music } = setup();
    store.getState().set({ selectedClips: [v.id, music.id] });
    tagSound(store, 'sfx');
    expect(now().audioTracks.map((t) => t.clips[0]?.soundType)).toEqual(['sfx', 'sfx']);
    expect(label()).toBe('Set Audio Type');
    tagSound(store, null);
    expect(label()).toBe('Clear Audio Type');
  });

  it('measures clips and matches them to their targets', () => {
    const { store, now, sequence, voice, music } = setup();
    const power = new Map([[voice.sourceId, steady(-31)]]);
    const loudness = clipLoudness(sequence, [voice], power);
    expect(loudness.get(voice.id)).toBeCloseTo(-31, 3);
    store.getState().set({ selectedClips: [voice.id, music.id] });
    autoMatch(store, loudness);
    expect(now().audioTracks.map((t) => t.clips[0]?.gain)).toEqual([8, 0]);
  });

  it('ducks the selected music, or all of it with none selected', () => {
    const { store, now, label, sequence, voice, music } = setup();
    expect(duckTargets(sequence, []).map((c) => c.id)).toEqual([music.id]);
    expect(duckTargets(sequence, [voice.id])).toEqual([music]);
    // Everything shares the fixture's media, so give it speech throughout.
    generateDucking(store, DEFAULT_DUCKING, levelFrom(new Map([[voice.sourceId, steady(-20)]])));
    expect(label()).toBe('Generate Ducking Keyframes');
    const level = now().audioTracks[1]!.clips[0]!.effects.find((e) => e.type === 'volume')!.params
      .level!;
    expect(level.keyframes?.map((k) => [Number(k.time.toFixed(2)), k.value])).toEqual([
      [1.2, 0],
      [2, -18],
      [4, -18],
      [4.8, 0],
    ]);
    const steps = store.getState().history.entries.length;
    generateDucking(store, DEFAULT_DUCKING, levelFrom(new Map([[voice.sourceId, steady(-20)]])));
    expect(store.getState().history.entries).toHaveLength(steps);
  });
});
