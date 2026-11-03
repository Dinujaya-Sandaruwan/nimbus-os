import { beforeEach, describe, expect, it } from 'vitest';

import {
  addToPlaylist,
  clearUnplayable,
  createPlaylist,
  deletePlaylist,
  freeName,
  markUnplayable,
  movePlaylistSong,
  parseMemory,
  readSavedQueue,
  recordPlayed,
  removeFromPlaylist,
  renamePlaylist,
  saveQueue,
  setCrossfade,
  setSort,
  toggleFavourite,
  useMusicStore,
} from './store';

beforeEach(() => {
  useMusicStore.setState(parseMemory(null));
  localStorage.clear();
});

describe('music memory', () => {
  it('favourites and unfavourites a song', () => {
    toggleFavourite('/a.mp3');
    expect(useMusicStore.getState().favourites['/a.mp3']).toBeGreaterThan(0);
    toggleFavourite('/a.mp3');
    expect(useMusicStore.getState().favourites).toEqual({});
  });

  it('keeps a playlist name unique and non-empty', () => {
    const first = createPlaylist();
    expect(first.name).toBe('New Playlist');
    expect(createPlaylist('  ').name).toBe('New Playlist 2');
    renamePlaylist(first.id, '   ');
    expect(useMusicStore.getState().playlists[0]?.name).toBe('New Playlist');
    renamePlaylist(first.id, 'Road Trip');
    expect(useMusicStore.getState().playlists[0]?.name).toBe('Road Trip');
    expect(freeName('Road Trip', useMusicStore.getState().playlists)).toBe('Road Trip 2');
    deletePlaylist(first.id);
    expect(useMusicStore.getState().playlists).toHaveLength(1);
  });

  it('adds only the songs a playlist lacks, and edits it', () => {
    const { id } = createPlaylist('Mix', ['a', 'b']);
    expect(addToPlaylist(id, ['b', 'c', 'c'])).toBe(1);
    movePlaylistSong(id, 2, 0);
    expect(useMusicStore.getState().playlists[0]?.paths).toEqual(['c', 'a', 'b']);
    removeFromPlaylist(id, 'a');
    expect(useMusicStore.getState().playlists[0]?.paths).toEqual(['c', 'b']);
  });

  it('keeps one history entry per song, newest first, up to a limit', () => {
    recordPlayed('a', 1);
    recordPlayed('b', 2);
    recordPlayed('a', 3);
    expect(useMusicStore.getState().recents.map((r) => r.path)).toEqual(['a', 'b']);
    for (let i = 0; i < 300; i++) recordPlayed(`song${i}`, i);
    expect(useMusicStore.getState().recents).toHaveLength(200);
  });

  it('clamps the crossfade and flips the sort direction on the same column', () => {
    setCrossfade(90);
    expect(useMusicStore.getState().crossfade).toBe(12);
    setSort('title');
    expect(useMusicStore.getState().sort).toEqual({ key: 'title', descending: true });
    setSort('artist');
    expect(useMusicStore.getState().sort).toEqual({ key: 'artist', descending: false });
  });

  it('remembers and forgets videos that refused to play', () => {
    markUnplayable('abc', 150);
    expect(useMusicStore.getState().unplayable.abc?.code).toBe(150);
    clearUnplayable('abc');
    expect(useMusicStore.getState().unplayable).toEqual({});
  });

  it('survives damaged saved settings', () => {
    expect(parseMemory('not json').layout).toBe('grid');
    const parsed = parseMemory(
      JSON.stringify({
        crossfade: 'loud',
        layout: 'list',
        playlists: [{ id: 'x', name: 'ok', paths: [] }, 3],
        recents: 'nope',
        eq: { bands: [1, 2] },
        sort: { key: 'nonsense' },
      }),
    );
    expect(parsed.crossfade).toBe(0);
    expect(parsed.layout).toBe('list');
    expect(parsed.playlists).toHaveLength(1);
    expect(parsed.recents).toEqual([]);
    expect(parsed.eq.bands).toHaveLength(10);
    expect(parsed.sort.key).toBe('title');
  });

  it('saves settings as they change', () => {
    toggleFavourite('/saved.mp3');
    expect(localStorage.getItem('pepol.music')).toContain('/saved.mp3');
  });

  it('saves and reads back a queue, rejecting a damaged one', () => {
    const queue = { paths: ['a'], order: [0], position: 0, time: 12 };
    saveQueue(queue);
    expect(readSavedQueue()).toEqual(queue);
    localStorage.setItem('pepol.music.queue', '{"paths":3}');
    expect(readSavedQueue()).toBeNull();
    saveQueue(null);
    expect(readSavedQueue()).toBeNull();
  });
});
