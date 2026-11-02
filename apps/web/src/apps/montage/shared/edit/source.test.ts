import { describe, expect, it } from 'vitest';

import { setMediaMarks } from './markers';
import { editRange, sourceEdit } from './source';
import { fixture, layout } from './testing';

describe('three-point edits', () => {
  it('places marks from the playhead, or backtimes to the out point', () => {
    const { sequence } = fixture();
    expect(editRange(sequence, 12, 30)).toEqual({ start: 12, duration: 30 });
    expect(editRange({ ...sequence, inPoint: 5, outPoint: 25 }, 12, 30)).toEqual({
      start: 5,
      duration: 20,
    });
    expect(editRange({ ...sequence, outPoint: 40 }, 12, 30)).toEqual({ start: 10, duration: 30 });
  });

  it('overwrites the marked source onto the patched tracks, linked', () => {
    const { project, media, clip, build } = fixture();
    const marked = setMediaMarks(project, media.id, { inPoint: 2, outPoint: 3 });
    const item = marked.items[media.id]!;
    if (item.kind !== 'media') throw new Error('media expected');
    const sequence = build([[clip('a', 0, 60)]]);
    const patch = { video: sequence.videoTracks[0]!.id, audio: sequence.audioTracks[0]!.id };
    const result = sourceEdit(marked, sequence, item, patch, 10, 'overwrite')!;
    expect(layout(result.sequence)[0]).toEqual(['a 0+10', 'clip.mp4 10+30', 'a 40+20']);
    expect(layout(result.sequence)[2]).toEqual(['clip.mp4 10+30']);
    expect(result.playhead).toBe(40);
    const [v, a] = [
      result.sequence.videoTracks[0]!.clips[1]!,
      result.sequence.audioTracks[0]!.clips[0]!,
    ];
    expect(v.sourceIn).toBe(2);
    expect(v.linkId).not.toBeNull();
    expect(v.linkId).toBe(a.linkId);
  });

  it('inserts, pushing clips along', () => {
    const { project, media, clip, build } = fixture();
    const sequence = build([[clip('a', 0, 60)]]);
    const patch = { video: sequence.videoTracks[0]!.id, audio: null };
    const result = sourceEdit(project, sequence, media, patch, 30, 'insert')!;
    expect(layout(result.sequence)[0]).toEqual(['a 0+30', 'clip.mp4 30+300', 'a 330+30']);
  });
});
