import { describe, expect, it } from 'vitest';

import { createMediaItem, createProject } from '../../shared/model/create';
import type { MediaInfo, ProjectItem } from '../../shared/model/types';
import { importPaths, partlyImported, type ImportDeps } from './import';

const INFO: MediaInfo = {
  duration: 4,
  still: false,
  hasVideo: true,
  hasAudio: false,
  width: 1280,
  height: 720,
  rotation: 0,
  rate: { num: 25, den: 1 },
  videoCodec: 'avc',
  audioCodec: null,
  channels: 0,
  sampleRate: 0,
  size: 10,
};

/** A small tree: /shoot holds clips, a notes file and a Day 2 folder. */
const TREE: Record<string, string[] | null> = {
  '/shoot': [
    '/shoot/b.mp4',
    '/shoot/a.mp4',
    '/shoot/notes.txt',
    '/shoot/.hidden.mp4',
    '/shoot/Day 2',
  ],
  '/shoot/Day 2': ['/shoot/Day 2/c.wav'],
  '/shoot/a.mp4': null,
  '/shoot/b.mp4': null,
  '/shoot/Day 2/c.wav': null,
  '/broken.mov': null,
  '/readme.pdf': null,
};

const entry = (path: string) => ({
  name: path.slice(path.lastIndexOf('/') + 1),
  path,
  type: TREE[path] ? ('directory' as const) : ('file' as const),
});

const deps: ImportDeps = {
  stat: (path) => Promise.resolve(path in TREE ? entry(path) : null),
  list: (path) => Promise.resolve((TREE[path] ?? []).map(entry)),
  probe: (path) =>
    path === '/broken.mov'
      ? Promise.reject(new Error('Montage doesn’t support this file format.'))
      : Promise.resolve(INFO),
};

const names = (items: ProjectItem[]) => items.map((item) => item.name).sort();

describe('importing', () => {
  it('turns folders into bins and skips what it can’t play', async () => {
    const progress: number[] = [];
    const result = await importPaths(createProject(), ['/shoot'], null, {
      deps,
      onProgress: (done) => progress.push(done),
    });
    const items = Object.values(result.project.items);
    const shoot = items.find((item) => item.name === 'shoot');
    const day2 = items.find((item) => item.name === 'Day 2');
    expect(shoot?.kind).toBe('bin');
    expect(day2?.binId).toBe(shoot?.id);
    expect(names(items.filter((item) => item.binId === shoot?.id))).toEqual([
      'Day 2',
      'a.mp4',
      'b.mp4',
    ]);
    expect(names(items.filter((item) => item.binId === day2?.id))).toEqual(['c.wav']);
    expect(result.added).toEqual([shoot?.id]);
    expect(result.failures).toEqual([]);
    expect(progress).toEqual([0, 1, 2, 3]);
  });

  it('reports files it couldn’t import and keeps the rest', async () => {
    const result = await importPaths(
      createProject(),
      ['/shoot/a.mp4', '/broken.mov', '/readme.pdf', '/gone.mp4'],
      null,
      { deps },
    );
    const items = Object.values(result.project.items);
    expect(names(items)).toEqual(['a.mp4']);
    expect(result.added).toEqual([items[0]?.id]);
    expect(result.failures.map((f) => f.path).sort()).toEqual([
      '/broken.mov',
      '/gone.mp4',
      '/readme.pdf',
    ]);
  });

  it('keeps two imports of a folder apart', async () => {
    const first = await importPaths(createProject(), ['/shoot'], null, { deps });
    const second = await importPaths(first.project, ['/shoot'], null, { deps });
    const bins = Object.values(second.project.items).filter(
      (item) => item.kind === 'bin' && item.binId === null,
    );
    expect(names(bins)).toEqual(['shoot', 'shoot 2']);
  });
});

describe('partlyImported', () => {
  it('says which stream of a file the browser could not decode', () => {
    const video = createMediaItem('/a.mov', {
      ...INFO,
      hasVideo: false,
      hasAudio: true,
      videoCodec: 'hevc',
      audioCodec: 'aac',
    });
    const audio = createMediaItem('/b.mp4', {
      ...INFO,
      hasVideo: true,
      hasAudio: false,
      videoCodec: 'avc',
      audioCodec: 'ac3',
    });
    const [first, second] = partlyImported([video, audio]);
    expect(first).toContain('HEVC video');
    expect(first).toContain('only the sound');
    expect(second).toContain('AC3 audio');
    expect(second).toContain('only the picture');
  });

  it('says nothing about a file that simply has no such stream', () => {
    const music = createMediaItem('/c.wav', {
      ...INFO,
      hasVideo: false,
      hasAudio: true,
      videoCodec: null,
      audioCodec: 'pcm-s16',
    });
    const silent = createMediaItem('/d.mp4', {
      ...INFO,
      hasVideo: true,
      hasAudio: false,
      videoCodec: 'avc',
      audioCodec: null,
    });
    expect(partlyImported([music, silent])).toEqual([]);
  });
});
