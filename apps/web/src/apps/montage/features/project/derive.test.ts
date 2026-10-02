import { describe, expect, it } from 'vitest';

import { createMediaItem, createProject } from '../../shared/model/create';
import type { MediaInfo, MediaItem } from '../../shared/model/types';
import { addItems } from '../../shared/model/items';
import { markedRange } from '../../shared/model/sources';
import { canSubclip, makeSubclip } from './derive';

const INFO: MediaInfo = {
  duration: 10,
  still: false,
  hasVideo: true,
  hasAudio: true,
  width: 1280,
  height: 720,
  rotation: 0,
  rate: { num: 25, den: 1 },
  videoCodec: 'avc',
  audioCodec: 'aac',
  channels: 2,
  sampleRate: 44100,
  size: 1000,
};

function withItem(item: MediaItem) {
  return addItems(createProject(), [item]);
}

describe('subclips', () => {
  it('cover the marked part and stack inside an earlier subclip', () => {
    const clip = { ...createMediaItem('/v/beach.mp4', INFO), inPoint: 2, outPoint: 6 };
    const { project, subclip } = makeSubclip(withItem(clip), clip);
    expect(subclip.range).toEqual({ start: 2, end: 6 });
    expect(subclip.name).toBe('beach.mp4.Subclip');
    expect(subclip.inPoint).toBeNull();
    expect(project.items[subclip.id]).toBe(subclip);

    // Marks outside a subclip's range are held to it.
    const marked = { ...subclip, inPoint: 1, outPoint: 4 };
    expect(markedRange(marked)).toEqual({ start: 2, end: 4 });
    expect(makeSubclip(project, clip).subclip.name).toBe('beach.mp4.Subclip 2');
  });

  it('aren’t made of stills or empty ranges', () => {
    const still = createMediaItem('/v/a.png', { ...INFO, still: true, duration: 0 });
    expect(canSubclip(still)).toBe(false);
    const clip = { ...createMediaItem('/v/beach.mp4', INFO), inPoint: 5, outPoint: 5 };
    expect(canSubclip(clip)).toBe(false);
    expect(canSubclip({ ...clip, outPoint: 7 })).toBe(true);
  });
});
