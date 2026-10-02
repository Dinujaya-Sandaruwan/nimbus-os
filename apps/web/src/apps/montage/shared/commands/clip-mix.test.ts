import { describe, expect, it } from 'vitest';

import { putSequence } from '../edit/sequence';
import { fixture } from '../edit/testing';
import { getSequence } from '../model/lookup';
import { effectOf } from '../render/params';
import { createMontageStore } from '../store/store';
import { dragClipMix, mixedClip, setClipMix, toggleClipKeyframes } from './clip-mix';

function setup() {
  const { project, clip, build } = fixture();
  const a = clip('a', 0, 30, { kind: 'audio' });
  const b = clip('b', 30, 30, { kind: 'audio' });
  const sequence = build([[]], [[a, b]]);
  const store = createMontageStore(putSequence(project, sequence), null, 'Untitled');
  store.getState().openSequence(sequence.id);
  const now = () => getSequence(store.getState().project, sequence.id)!;
  const param = (index: number, type: string, key: string) =>
    effectOf(now().audioTracks[0]!.clips[index]!, type)?.params[key];
  const at = (frame: number) => {
    store.getState().updateView(sequence.id, { playhead: frame });
  };
  return { store, sequence, a, b, param, at };
}

describe('clip mixer commands', () => {
  it('works the clip under the playhead on each track', () => {
    const { sequence, a, b } = setup();
    const track = sequence.audioTracks[0]!.id;
    expect(mixedClip(sequence, track, 10)?.id).toBe(a.id);
    expect(mixedClip(sequence, track, 30)?.id).toBe(b.id);
    expect(mixedClip(sequence, track, 90)).toBeNull();
    expect(mixedClip(sequence, sequence.videoTracks[0]!.id, 10)).toBeNull();
  });

  it('sets level and pan, as one History step per drag', () => {
    const { store, a, param } = setup();
    setClipMix(store, a.id, 'balance', -40);
    expect(param(0, 'panner', 'balance')?.value).toBe(-40);
    const entries = store.getState().history.entries.length;
    const drag = dragClipMix(store, a.id, 'level');
    drag(-3);
    drag(-8);
    expect(param(0, 'volume', 'level')?.value).toBe(-8);
    expect(store.getState().history.entries.length).toBe(entries + 1);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Clip Volume');
  });

  it('writes keyframes at the playhead once keyframing is on', () => {
    const { store, a, param, at } = setup();
    at(0);
    toggleClipKeyframes(store, a.id, 'level');
    at(15);
    const drag = dragClipMix(store, a.id, 'level');
    drag(-6);
    at(20);
    drag(-12);
    expect(param(0, 'volume', 'level')?.keyframes?.map((k) => [k.time, k.value])).toEqual([
      [0, 0],
      [0.5, -6],
      [20 / 30, -12],
    ]);
  });
});
