// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { currentTrack, playTracks, stop, usePlayerStore } from '@/stores/player';

import type { Catalogue } from '../shared/catalogue';
import { playOptions, provideEngine } from '../shared/playback';
import { readSavedQueue, saveQueue, useMusicStore } from '../shared/store';

import { fakeEngine, song } from './testing';
import { useSessionPersistence } from './useSessionPersistence';

const one = song('One');
const two = song('Two');

const catalogue = (loading: boolean): Catalogue => ({
  all: [one, two],
  driving: [],
  local: [one, two],
  byPath: new Map([one, two].map((t) => [t.path, t])),
  folder: '/home/me/Music',
  loading,
});
const ready = catalogue(false);
const reading = catalogue(true);

const saved = { paths: [one.path, two.path], order: [0, 1], position: 1, time: 42 };

beforeAll(() => provideEngine(fakeEngine()));

beforeEach(() => {
  localStorage.clear();
  stop();
  useMusicStore.setState({ recents: [] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useSessionPersistence', () => {
  it('brings the queue back paused once the library is read', () => {
    saveQueue(saved);
    const { rerender } = renderHook(({ c }) => useSessionPersistence(c, false), {
      initialProps: { c: reading },
    });
    expect(currentTrack()).toBeNull();
    rerender({ c: ready });
    expect(currentTrack()?.path).toBe(two.path);
    expect(usePlayerStore.getState().status).not.toBe('playing');
  });

  it('leaves the saved queue alone when a file was asked for', () => {
    saveQueue(saved);
    renderHook(() => useSessionPersistence(ready, true));
    expect(currentTrack()).toBeNull();
    expect(readSavedQueue()).toEqual(saved);
  });

  it('keeps what was saved while the library is still being read', () => {
    saveQueue(saved);
    const { unmount } = renderHook(() => useSessionPersistence(reading, false));
    unmount();
    expect(readSavedQueue()).toEqual(saved);
  });

  it('saves the queue as it changes, a few seconds late', () => {
    vi.useFakeTimers();
    renderHook(() => useSessionPersistence(ready, false));
    playTracks([one, two], 1, playOptions());
    expect(readSavedQueue()).toBeNull();
    vi.advanceTimersByTime(6000);
    expect(readSavedQueue()?.paths).toEqual([one.path, two.path]);
  });

  it('saves when closing', () => {
    const { unmount } = renderHook(() => useSessionPersistence(ready, false));
    playTracks([one, two], 0, playOptions());
    unmount();
    expect(readSavedQueue()?.paths).toEqual([one.path, two.path]);
  });

  it('notes a song once when it starts playing, not when it is only restored', () => {
    saveQueue(saved);
    renderHook(() => useSessionPersistence(ready, false));
    expect(useMusicStore.getState().recents).toEqual([]);
    usePlayerStore.setState({ status: 'playing' });
    usePlayerStore.setState({ time: 3 });
    expect(useMusicStore.getState().recents.map((r) => r.path)).toEqual([two.path]);
  });
});
