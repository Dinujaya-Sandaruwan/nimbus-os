import { describe, expect, it } from 'vitest';

import { fixture, INFO } from '../edit/testing';
import { createMediaItem } from '../model/create';
import { getSequence } from '../model/lookup';
import { placeTake, takeName } from './voice-over';

const take = createMediaItem('/home/user/Videos/Voice-overs/Voice-over 1.wav', {
  ...INFO,
  duration: 2.5,
  hasVideo: false,
  width: 0,
  height: 0,
  rate: null,
  videoCodec: null,
  audioCodec: 'pcm-s16',
  channels: 1,
});

describe('voice-over takes', () => {
  it('are laid over the track from where recording began, as audio', () => {
    const { project, sequence, clip, build } = fixture();
    const under = clip('Music', 0, 300, { kind: 'audio' });
    const withMusic = { ...project, items: { ...project.items, [sequence.id]: build([], [[under]]) } };
    const track = sequence.audioTracks[0];
    if (!track) throw new Error('no A1');
    const next = placeTake(withMusic, sequence.id, track.id, take, 60);
    expect(next.items[take.id]).toBe(take);
    const clips = getSequence(next, sequence.id)?.audioTracks[0]?.clips ?? [];
    // 2.5 s at 30 fps is 75 frames, cut into the music underneath.
    expect(clips.map((c) => [c.name, c.start, c.duration])).toEqual([
      ['Music', 0, 60],
      ['Voice-over 1.wav', 60, 75],
      ['Music', 135, 165],
    ]);
  });

  it('are still imported if their track has gone', () => {
    const { project, sequence } = fixture();
    const next = placeTake(project, sequence.id, 'gone', take, 0);
    expect(next.items[take.id]).toBe(take);
    expect(getSequence(next, sequence.id)).toEqual(getSequence(project, sequence.id));
  });

  it('are named after the first free number', async () => {
    const taken = new Set(['Voice-over 1.wav', 'Voice-over 2.wav']);
    expect(await takeName((name) => Promise.resolve(taken.has(name)))).toBe('Voice-over 3.wav');
  });
});
