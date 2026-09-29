import { describe, expect, it } from 'vitest';

import type { MediaItem } from '../model/types';
import { applyScenes, cutFrames } from './scenes';
import { fixture, layout } from './testing';

const none = { cut: false, markers: false, subclips: false };

describe('Scene Edit Detection', () => {
  it('finds the frames where a clip reaches each scene change', () => {
    const { sequence, clip } = fixture();
    expect(cutFrames(clip('v', 0, 150), sequence, [2, 3.5, 9])).toEqual([60, 105]);
    expect(cutFrames(clip('r', 0, 150, { reversed: true }), sequence, [2])).toEqual([90]);
    expect(cutFrames(clip('f', 30, 75, { speed: 2 }), sequence, [2])).toEqual([60]);
    expect(cutFrames(clip('h', 0, 30, { speed: 0 }), sequence, [0.5])).toEqual([]);
  });

  it('cuts a clip and its linked audio at each change', () => {
    const { project, clip, build } = fixture();
    const v = clip('v', 0, 150, { linkId: 'L' });
    const a = clip('a', 0, 150, { kind: 'audio', linkId: 'L' });
    const found = new Map([[v.id, [2, 3.5]]]);
    const { sequence } = applyScenes(project, build([[v]], [[a]]), found, { ...none, cut: true });
    expect(layout(sequence)).toEqual([
      ['v 0+60', 'v 60+45', 'v 105+45'],
      [],
      ['a 0+60', 'a 60+45', 'a 105+45'],
      [],
    ]);
    const links = (i: number) => [
      sequence.videoTracks[0]!.clips[i]!.linkId,
      sequence.audioTracks[0]!.clips[i]!.linkId,
    ];
    for (const i of [0, 1, 2]) expect(new Set(links(i)).size).toBe(1);
    expect(new Set([0, 1, 2].map((i) => links(i)[0])).size).toBe(3);
  });

  it('marks each change and makes a subclip of each scene', () => {
    const { project, clip, build, media } = fixture();
    const v = clip('v', 0, 150);
    const found = new Map([[v.id, [2, 3.5]]]);
    const choice = { ...none, markers: true, subclips: true };
    const result = applyScenes(project, build([[v]]), found, choice);
    const marked = result.sequence.videoTracks[0]!.clips[0]!;
    expect(marked.markers.map((m) => m.time)).toEqual([2, 3.5]);
    const subclips = Object.values(result.project.items).filter(
      (item): item is MediaItem => item.kind === 'media' && item.id !== media.id,
    );
    expect(subclips.map((s) => [s.name, s.range])).toEqual([
      ['v Scene 01', { start: 0, end: 2 }],
      ['v Scene 02', { start: 2, end: 3.5 }],
      ['v Scene 03', { start: 3.5, end: 5 }],
    ]);
  });
});
