import { describe, expect, it } from 'vitest';

import { audible, addTracks, deleteTracks, emptyTracks, setTrack } from './tracks';
import { fixture } from './testing';

describe('tracks', () => {
  it('adds tracks where asked', () => {
    const { sequence } = fixture();
    const [v1, v2] = sequence.videoTracks.map((t) => t.id);
    const added = addTracks(sequence, 'video', 2, 1);
    expect(added.ids).toHaveLength(2);
    expect(added.sequence.videoTracks.map((t) => t.id)).toEqual([v1, ...added.ids, v2]);
    expect(addTracks(sequence, 'audio').sequence.audioTracks).toHaveLength(3);
  });

  it('deletes tracks but keeps one of each kind', () => {
    const { sequence } = fixture();
    const all = new Set([...sequence.videoTracks, ...sequence.audioTracks].map((t) => t.id));
    const left = deleteTracks(sequence, all);
    expect([left.videoTracks.length, left.audioTracks.length]).toEqual([1, 1]);
  });

  it('finds empty tracks', () => {
    const { clip, build } = fixture();
    const sequence = build([[clip('a', 0, 30)]]);
    expect(emptyTracks(sequence, 'video')).toEqual(new Set([sequence.videoTracks[1]!.id]));
    expect(emptyTracks(sequence).size).toBe(3);
  });

  it('hears only soloed tracks when any is soloed', () => {
    const { sequence } = fixture();
    const [a1, a2] = sequence.audioTracks;
    const soloed = setTrack(sequence, a1!.id, { solo: true });
    expect(audible(soloed, soloed.audioTracks[0]!)).toBe(true);
    expect(audible(soloed, soloed.audioTracks[1]!)).toBe(false);
    const muted = setTrack(sequence, a2!.id, { output: false });
    expect(audible(muted, muted.audioTracks[1]!)).toBe(false);
  });
});
