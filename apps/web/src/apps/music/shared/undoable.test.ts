// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { addToQueue, next, playTracks, stop, usePlayerStore } from '@/stores/player';

import { fakeEngine, song } from '../app/testing';

import { goTo, useNavStore } from './nav';
import { playOptions, provideEngine } from './playback';
import { createPlaylist, useMusicStore } from './store';
import { clearUpNextWithUndo, deletePlaylistWithUndo } from './undoable';

const undo = () => useNavStore.getState().flash?.action?.run();
const titles = () => {
  const { queue, order } = usePlayerStore.getState();
  return order.map((i) => queue[i]?.title);
};

beforeAll(() => provideEngine(fakeEngine()));

afterEach(() => {
  stop();
  useMusicStore.setState({ playlists: [] });
  useNavStore.setState({ flash: null, view: { kind: 'driving' } });
});

describe('deleting a playlist', () => {
  it('puts it back in its place and on screen', () => {
    createPlaylist('First', ['/a.mp3']);
    const second = createPlaylist('Second', ['/b.mp3']);
    createPlaylist('Third');
    goTo({ kind: 'playlist', id: second.id });

    deletePlaylistWithUndo(second.id);
    expect(useMusicStore.getState().playlists.map((p) => p.name)).toEqual(['First', 'Third']);
    expect(useNavStore.getState().view).toEqual({ kind: 'songs' });
    expect(useNavStore.getState().flash?.text).toBe('Deleted “Second”');

    undo();
    expect(useMusicStore.getState().playlists.map((p) => p.name)).toEqual([
      'First',
      'Second',
      'Third',
    ]);
    expect(useNavStore.getState().view).toEqual({ kind: 'playlist', id: second.id });
    expect(useNavStore.getState().flash).toBeNull();
  });

  it('leaves the view alone when another page was open', () => {
    const playlist = createPlaylist('Some');
    goTo({ kind: 'albums' });
    deletePlaylistWithUndo(playlist.id);
    expect(useNavStore.getState().view).toEqual({ kind: 'albums' });
    undo();
    expect(useNavStore.getState().view).toEqual({ kind: 'albums' });
  });
});

describe('clearing Up Next', () => {
  const songs = [song('One'), song('Two'), song('Three')];

  it('brings the waiting songs back', () => {
    playTracks(songs, 0, playOptions());
    clearUpNextWithUndo();
    expect(titles()).toEqual(['One']);
    expect(useNavStore.getState().flash?.text).toBe('Cleared 2 songs from Up Next');
    undo();
    expect(titles()).toEqual(['One', 'Two', 'Three']);
  });

  it('keeps what was added since, after the songs it puts back', () => {
    playTracks(songs, 0, playOptions());
    clearUpNextWithUndo();
    addToQueue([song('Four')]);
    undo();
    expect(titles()).toEqual(['One', 'Two', 'Three', 'Four']);
  });

  it('says so when the queue has been replaced', () => {
    playTracks(songs, 0, playOptions());
    clearUpNextWithUndo();
    playTracks([song('Other')], 0, playOptions());
    undo();
    expect(titles()).toEqual(['Other']);
    expect(useNavStore.getState().flash?.text).toMatch(/can’t come back/);
  });

  it('still works after the song has moved on', () => {
    playTracks(songs, 0, playOptions());
    next();
    clearUpNextWithUndo();
    undo();
    expect(titles()).toEqual(['One', 'Two', 'Three']);
  });
});
