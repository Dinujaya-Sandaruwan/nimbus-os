import { describe, expect, it } from 'vitest';

import {
  addClipMarker,
  addSequenceMarker,
  createMarker,
  markClip,
  markedFrames,
  removeSequenceMarkers,
  setInPoint,
  setMediaMarks,
  setOutPoint,
} from './markers';
import { fixture } from './testing';

describe('in and out points', () => {
  it('clears the other mark when they cross', () => {
    const { sequence } = fixture();
    const marked = setOutPoint(setInPoint(sequence, 10), 40);
    expect([marked.inPoint, marked.outPoint]).toEqual([10, 40]);
    expect(setInPoint(marked, 50).outPoint).toBeNull();
    expect(setOutPoint(marked, 5).inPoint).toBeNull();
    expect(markedFrames(setInPoint(sequence, 10), 90)).toEqual({ from: 10, to: 90 });
  });

  it('marks the clip under the playhead on the topmost track', () => {
    const { clip, build } = fixture();
    const sequence = build([[clip('a', 0, 60)], [clip('b', 20, 20)]]);
    const ids = new Set(sequence.videoTracks.map((t) => t.id));
    const marked = markClip(sequence, 30, ids);
    expect([marked.inPoint, marked.outPoint]).toEqual([20, 40]);
  });

  it('marks media in seconds', () => {
    const { project, media } = fixture();
    const marked = setMediaMarks(project, media.id, { inPoint: 2, outPoint: 5 });
    const item = marked.items[media.id];
    expect(item?.kind === 'media' && [item.inPoint, item.outPoint]).toEqual([2, 5]);
    const crossed = setMediaMarks(marked, media.id, { inPoint: 6 }).items[media.id];
    expect(crossed?.kind === 'media' && crossed.outPoint).toBeNull();
  });
});

describe('markers', () => {
  it('keeps sequence markers in time order', () => {
    const { sequence } = fixture();
    const late = createMarker(60);
    const early = createMarker(10, { name: 'Start' });
    const marked = addSequenceMarker(addSequenceMarker(sequence, late), early);
    expect(marked.markers.map((m) => m.time)).toEqual([10, 60]);
    expect(removeSequenceMarkers(marked, new Set([late.id])).markers).toEqual([early]);
    expect(removeSequenceMarkers(marked, 'all').markers).toEqual([]);
  });

  it('adds markers to clips', () => {
    const { clip, build } = fixture();
    const a = clip('a', 0, 60);
    const marked = addClipMarker(build([[a]]), a.id, createMarker(1.5));
    expect(marked.videoTracks[0]!.clips[0]!.markers.map((m) => m.time)).toEqual([1.5]);
  });
});
