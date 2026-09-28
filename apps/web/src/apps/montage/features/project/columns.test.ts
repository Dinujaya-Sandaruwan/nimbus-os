import { describe, expect, it } from 'vitest';

import { createBin, createMediaItem, createProject } from '../../shared/model/create';
import type { MediaInfo } from '../../shared/model/types';
import { cellText, sortItems, visibleItems } from './columns';
import { addItems } from '../../shared/model/items';

const MOVIE: MediaInfo = {
  duration: 10,
  still: false,
  hasVideo: true,
  hasAudio: true,
  width: 1080,
  height: 1920,
  rotation: 90,
  rate: { num: 25, den: 1 },
  videoCodec: 'avc',
  audioCodec: 'aac',
  channels: 2,
  sampleRate: 48000,
  size: 2048,
};

const SONG: MediaInfo = {
  ...MOVIE,
  duration: 65,
  hasVideo: false,
  width: 0,
  height: 0,
  rotation: 0,
  rate: null,
  channels: 1,
  sampleRate: 44100,
};

function setup() {
  const bin = createBin('Music');
  const movie = createMediaItem('/v/Clip 10.mp4', MOVIE);
  const song = createMediaItem('/a/theme.mp3', SONG, bin.id);
  const other = createMediaItem('/v/Clip 9.mp4', { ...MOVIE, duration: 5 });
  const project = addItems(createProject(), [bin, movie, song, other]);
  return { project, bin, movie, song, other };
}

describe('project columns', () => {
  it('shows media timing and stream info', () => {
    const { project, movie, song } = setup();
    expect(cellText(project, movie, 'frameRate')).toBe('25 fps');
    expect(cellText(project, movie, 'mediaStart')).toBe('00:00:00:00');
    expect(cellText(project, movie, 'mediaEnd')).toBe('00:00:09:24');
    expect(cellText(project, movie, 'mediaDuration')).toBe('00:00:10:00');
    expect(cellText(project, movie, 'videoInfo')).toBe('1920 x 1080 (1.0)');
    expect(cellText(project, movie, 'audioInfo')).toBe('48000 Hz - Stereo');
    expect(cellText(project, movie, 'type')).toBe('Movie');
    expect(cellText(project, song, 'frameRate')).toBe('');
    expect(cellText(project, song, 'mediaDuration')).toBe('00:01:05:00');
    expect(cellText(project, song, 'audioInfo')).toBe('44100 Hz - Mono');
  });

  it('sorts names naturally and timing as numbers', () => {
    const { project, bin, movie, other } = setup();
    const items = [movie, bin, other];
    const byName = sortItems(project, items, { column: 'name', descending: false });
    expect(byName.map((i) => i.name)).toEqual(['Clip 9.mp4', 'Clip 10.mp4', 'Music']);
    const byLength = sortItems(project, items, { column: 'mediaDuration', descending: true });
    expect(byLength.map((i) => i.name)).toEqual(['Clip 10.mp4', 'Clip 9.mp4', 'Music']);
  });

  it('searches the bin and everything inside it', () => {
    const { project, bin, song } = setup();
    expect(visibleItems(project, null, '').length).toBe(3);
    expect(visibleItems(project, null, 'THEME')).toEqual([song]);
    expect(visibleItems(project, bin.id, 'clip')).toEqual([]);
    expect(visibleItems(project, null, '/a/')).toEqual([song]);
  });
});
