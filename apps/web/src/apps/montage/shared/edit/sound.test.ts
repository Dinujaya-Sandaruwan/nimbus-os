import { describe, expect, it } from 'vitest';

import { matchLoudness, setSoundType } from './sound';
import { fixture } from './testing';

function setup() {
  const { clip, build } = fixture();
  const a = clip('a', 0, 30, { kind: 'audio', gain: 2 });
  const b = clip('b', 30, 30, { kind: 'audio' });
  const sequence = build([], [[a, b]]);
  const clips = (s: typeof sequence) => s.audioTracks[0]!.clips;
  return { a, b, sequence, clips };
}

describe('essential sound', () => {
  it('starts clips untagged and tags them', () => {
    const { a, b, sequence, clips } = setup();
    expect(clips(sequence).map((c) => c.soundType)).toEqual([null, null]);
    const tagged = setSoundType(sequence, [a.id], 'dialogue');
    expect(clips(tagged).map((c) => c.soundType)).toEqual(['dialogue', null]);
    expect(clips(setSoundType(tagged, [a.id, b.id], null)).map((c) => c.soundType)).toEqual([
      null,
      null,
    ]);
    expect(setSoundType(sequence, [a.id], null)).toBe(sequence);
  });

  it('sets gain so each kind plays at its loudness target', () => {
    const { a, b, sequence, clips } = setup();
    const tagged = setSoundType(setSoundType(sequence, [a.id], 'dialogue'), [b.id], 'music');
    const loudness = new Map([
      [a.id, -30.5],
      [b.id, -14],
    ]);
    const matched = matchLoudness(tagged, [a.id, b.id], loudness);
    expect(clips(matched).map((c) => c.gain)).toEqual([7.5, -11]);
  });

  it('leaves untagged, silent and unmeasured clips alone', () => {
    const { a, b, sequence } = setup();
    expect(matchLoudness(sequence, [a.id], new Map([[a.id, -30]]))).toBe(sequence);
    const tagged = setSoundType(sequence, [a.id, b.id], 'sfx');
    expect(matchLoudness(tagged, [a.id, b.id], new Map([[a.id, -Infinity]]))).toBe(tagged);
  });
});
