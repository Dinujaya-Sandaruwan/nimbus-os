import { describe, expect, it } from 'vitest';

import { findClip, getSource } from '../model/lookup';
import type { Sequence } from '../model/types';
import { addGraphic, graphicTrack } from './graphics';
import { fixture, layout } from './testing';

describe('graphicTrack', () => {
  it('picks the lowest free track above the pictures at the playhead', () => {
    const { clip, build } = fixture({ video: 3, audio: 1 });
    const sequence = build([[clip('a', 0, 60)], [], [clip('c', 100, 30)]]);
    expect(graphicTrack(sequence, 30, 60)).toBe(sequence.videoTracks[1]?.id);
    // V3 is free at 0 but its clip starts before the graphic would end.
    expect(graphicTrack(sequence, 60, 60)).toBe(sequence.videoTracks[0]?.id);
  });

  it('asks for a new track when the ones above are taken', () => {
    const { clip, build } = fixture({ video: 2, audio: 1 });
    const sequence = build([[clip('a', 0, 60)], [clip('b', 0, 60)]]);
    expect(graphicTrack(sequence, 10, 30)).toBeNull();
  });
});

describe('addGraphic', () => {
  it('lays a graphic over the pictures, named after its text', () => {
    const { project, sequence, clip, build } = fixture({ video: 1, audio: 1 });
    const start = {
      ...project,
      items: { ...project.items, [sequence.id]: build([[clip('a', 0, 300)]]) },
    };
    const added = addGraphic(
      start,
      sequence.id,
      30,
      [{ type: 'graphic-shape' }, { type: 'graphic-text', values: { text: 'Hello\nWorld' } }],
      null,
    );
    if (!added) throw new Error('no graphic');
    const next = added.project.items[sequence.id] as Sequence;
    // A second video track was made for it, and it lasts the 5-second still duration.
    expect(layout(next)).toEqual([['a 0+300'], ['Hello 30+150'], []]);
    const ref = findClip(next, added.clipId);
    const item = getSource(added.project, ref?.clip.sourceId);
    expect(item).toMatchObject({ kind: 'generated', generator: 'graphic', name: 'Graphic' });
    const layers = ref?.clip.effects.filter((e) => !e.intrinsic) ?? [];
    expect(layers.map((e) => e.type)).toEqual(['graphic-shape', 'graphic-text']);
    expect(layers[1]?.params.text?.value).toBe('Hello\nWorld');
    expect(layers[1]?.params.position?.value).toEqual([960, 540]);
  });

  it('goes over what’s on a track it’s dropped on, unless the track is locked', () => {
    const { project, sequence, clip, build } = fixture({ video: 2, audio: 1 });
    const built = build([[clip('a', 0, 300)], []]);
    const start = { ...project, items: { ...project.items, [sequence.id]: built } };
    const v1 = built.videoTracks[0]!;
    const added = addGraphic(start, sequence.id, 30, [], null, 'Graphic', 1, v1.id);
    const next = added?.project.items[sequence.id] as Sequence;
    expect(next.videoTracks[0]?.clips.map((c) => [c.start, c.duration])).toEqual([
      [0, 30],
      [30, 30],
      [60, 240],
    ]);
    const locked = { ...built, videoTracks: [{ ...v1, locked: true }, built.videoTracks[1]!] };
    const lockedProject = { ...project, items: { ...project.items, [sequence.id]: locked } };
    expect(addGraphic(lockedProject, sequence.id, 30, [], null, 'Graphic', 1, v1.id)).toBeNull();
  });
});
