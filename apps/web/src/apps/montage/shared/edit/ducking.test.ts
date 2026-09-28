import { describe, expect, it } from 'vitest';

import type { Clip } from '../model/types';
import { DEFAULT_DUCKING, duckedLevel, duckThreshold, soundingRegions } from './ducking';
import { fixture } from './testing';

const FLAT = { value: 0, keyframes: null };

function setup(dialogue: [number, number][], quiet: string[] = []) {
  const { clip, build } = fixture();
  const lines = dialogue.map(([start, duration], i) =>
    clip(`d${String(i)}`, start, duration, { kind: 'audio', soundType: 'dialogue' }),
  );
  const music = clip('m', 0, 300, { kind: 'audio', soundType: 'music' });
  const sequence = build([], [lines, [music]]);
  // Dialogue speaks at -20 LUFS unless it's in `quiet`; music is always loud.
  const levelAt = (c: Clip) => (quiet.includes(c.name) ? -60 : -20);
  return { clip, sequence, music, levelAt };
}

const round = (regions: [number, number][]) =>
  regions.map(([a, b]) => [Math.round(a * 10) / 10, Math.round(b * 10) / 10]);

describe('ducking', () => {
  it('ducks under quieter sound as sensitivity rises', () => {
    expect(duckThreshold(0)).toBe(-20);
    expect(duckThreshold(10)).toBe(-60);
    expect(duckThreshold(6)).toBeLessThan(duckThreshold(5));
  });

  it('finds where the chosen kinds sound, closing short gaps', () => {
    const { sequence, levelAt } = setup([
      [60, 60],
      [135, 45],
      [240, 30],
    ]);
    expect(round(soundingRegions(sequence, DEFAULT_DUCKING, levelAt))).toEqual([
      [2, 6],
      [8, 9],
    ]);
    const music = { ...DEFAULT_DUCKING, against: ['music' as const] };
    expect(round(soundingRegions(sequence, music, levelAt))).toEqual([[0, 10]]);
  });

  it('leaves out quiet and untagged clips', () => {
    const { sequence, levelAt } = setup([[60, 60]], ['d0']);
    expect(soundingRegions(sequence, DEFAULT_DUCKING, levelAt)).toEqual([]);
    const { clip, build } = fixture();
    const untagged = build([], [[clip('x', 0, 30, { kind: 'audio' })]]);
    expect(soundingRegions(untagged, DEFAULT_DUCKING, () => 0)).toEqual([]);
  });

  it('dips the music with fades either side', () => {
    const { sequence, music } = setup([]);
    const level = duckedLevel(music, sequence, FLAT, [[2, 4]], DEFAULT_DUCKING);
    expect(level.keyframes?.map((k) => [Number(k.time.toFixed(2)), k.value])).toEqual([
      [1.2, 0],
      [2, -18],
      [4, -18],
      [4.8, 0],
    ]);
  });

  it('picks up a fade the clip starts or ends inside', () => {
    const { clip, sequence } = setup([]);
    const late = clip('late', 45, 60, { kind: 'audio', sourceIn: 3 });
    const level = duckedLevel(late, sequence, { value: -2, keyframes: null }, [[2, 4]], {
      ...DEFAULT_DUCKING,
      fade: 1,
    });
    // The clip covers 1.5–3.5 s: it starts halfway down the fade and ends still ducked.
    expect(level.keyframes?.map((k) => [Number(k.time.toFixed(2)), k.value])).toEqual([
      [3, -11],
      [3.5, -20],
      [5, -20],
    ]);
    const early = clip('early', 0, 36, { kind: 'audio' });
    const fading = duckedLevel(early, sequence, FLAT, [[2, 4]], { ...DEFAULT_DUCKING, fade: 1 });
    expect(fading.keyframes?.map((k) => [Number(k.time.toFixed(2)), k.value])).toEqual([
      [1, 0],
      [1.2, -3.6],
    ]);
  });

  it('clears keyframes when nothing needs ducking', () => {
    const { sequence, music } = setup([]);
    const keyed = { value: 0, keyframes: [] };
    expect(duckedLevel(music, sequence, keyed, [], DEFAULT_DUCKING)).toEqual(FLAT);
  });
});
