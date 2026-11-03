import { describe, expect, it } from 'vitest';

import type { Track } from '@/stores/player';

import { resolveSavedQueue, savedQueueOf } from './session';

const track = (path: string): Track => ({ path, title: path, artist: '', album: '' });
const lookup = (...paths: string[]) => {
  const known = new Map(paths.map((p) => [p, track(p)]));
  return (path: string) => known.get(path);
};

describe('saving the queue', () => {
  it('has nothing to save without a current song', () => {
    expect(savedQueueOf({ queue: [], order: [], position: 0, time: 0 })).toBeNull();
  });

  it('saves paths, order and place', () => {
    expect(
      savedQueueOf({ queue: [track('a'), track('b')], order: [1, 0], position: 1, time: 12 }),
    ).toEqual({ paths: ['a', 'b'], order: [1, 0], position: 1, time: 12 });
  });

  it('drops the oldest history from a very long queue but keeps the current song', () => {
    const order = Array.from({ length: 2500 }, () => 0);
    const saved = savedQueueOf({ queue: [track('a')], order, position: 2400, time: 0 });
    expect(saved?.order).toHaveLength(2000);
    expect(saved?.position).toBe(1900);
  });
});

describe('restoring the queue', () => {
  it('puts everything back when all songs are still there', () => {
    const restored = resolveSavedQueue(
      { paths: ['a', 'b', 'c'], order: [2, 0, 1], position: 1, time: 30 },
      lookup('a', 'b', 'c'),
    );
    expect(restored?.order).toEqual([2, 0, 1]);
    expect(restored?.position).toBe(1);
    expect(restored?.time).toBe(30);
  });

  it('drops missing songs and keeps its place', () => {
    const restored = resolveSavedQueue(
      { paths: ['a', 'b', 'c'], order: [0, 1, 2], position: 2, time: 30 },
      lookup('b', 'c'),
    );
    expect(restored?.tracks.map((t) => t.path)).toEqual(['b', 'c']);
    expect(restored?.order).toEqual([0, 1]);
    expect(restored?.position).toBe(1);
    expect(restored?.time).toBe(30);
  });

  it('starts the next song from the top if the current one is gone', () => {
    const restored = resolveSavedQueue(
      { paths: ['a', 'b', 'c'], order: [0, 1, 2], position: 1, time: 30 },
      lookup('a', 'c'),
    );
    expect(restored?.position).toBe(1);
    expect(restored?.tracks[restored.order[1] ?? -1]?.path).toBe('c');
    expect(restored?.time).toBe(0);
  });

  it('gives up if no song is left', () => {
    expect(
      resolveSavedQueue({ paths: ['a'], order: [0], position: 0, time: 1 }, lookup()),
    ).toBeNull();
  });
});
