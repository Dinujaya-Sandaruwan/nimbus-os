import { describe, expect, it } from 'vitest';

import { createMediaItem, createProject } from '../../shared/model/create';
import type { MediaInfo } from '../../shared/model/types';
import { addItems } from '../../shared/model/items';
import { lastMediaFolder, relinkPath, siblingGuesses } from './relink';

const INFO: MediaInfo = {
  duration: 10,
  still: false,
  hasVideo: true,
  hasAudio: true,
  width: 1920,
  height: 1080,
  rotation: 0,
  rate: { num: 30, den: 1 },
  videoCodec: 'avc',
  audioCodec: 'aac',
  channels: 2,
  sampleRate: 48000,
  size: 1000,
};

describe('lastMediaFolder', () => {
  it('is the folder of the newest media, or nothing in an empty project', () => {
    expect(lastMediaFolder(createProject())).toBeUndefined();
    const project = addItems(createProject(), [
      createMediaItem('/old/a.mp4', INFO),
      createMediaItem('/new/b.mp4', INFO),
    ]);
    expect(lastMediaFolder(project)).toBe('/new');
  });
});

describe('relinking', () => {
  it('points every item using a file, subclips too, at its new place', () => {
    const clip = createMediaItem('/old/a.mp4', INFO);
    const subclip = { ...createMediaItem('/old/a.mp4', INFO), range: { start: 1, end: 2 } };
    const other = createMediaItem('/old/b.mp4', INFO);
    const project = addItems(createProject(), [clip, subclip, other]);
    const moved = { ...INFO, size: 2000 };
    const next = relinkPath(project, '/old/a.mp4', '/new/a.mp4', moved);
    expect(next.items[clip.id]).toMatchObject({ path: '/new/a.mp4', info: moved });
    expect(next.items[subclip.id]).toMatchObject({
      path: '/new/a.mp4',
      range: { start: 1, end: 2 },
    });
    expect(next.items[other.id]).toBe(other);
    expect(relinkPath(project, '/nowhere.mp4', '/x.mp4', INFO)).toBe(project);
  });

  it('guesses where the other missing files from the same folder went', () => {
    const a = createMediaItem('/old/a.mp4', INFO);
    const b = createMediaItem('/old/b.mp4', INFO);
    const c = createMediaItem('/elsewhere/c.mp4', INFO);
    const d = createMediaItem('/old/d.mp4', INFO);
    const project = addItems(createProject(), [a, b, c, d]);
    const offline = new Set([a.id, b.id, c.id]);
    expect(siblingGuesses(project, offline, '/old/a.mp4', '/new/a2.mp4')).toEqual([
      { from: '/old/b.mp4', to: '/new/b.mp4' },
    ]);
    // A file swapped in place of another in the same folder says nothing about the rest.
    expect(siblingGuesses(project, offline, '/old/a.mp4', '/old/a.mp4')).toEqual([]);
  });
});
