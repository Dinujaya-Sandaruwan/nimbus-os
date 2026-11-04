// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { notify } from '@/stores/notifications';
import { currentTrack, playTracks, stop, usePlayerStore } from '@/stores/player';
import { reportError } from '@/system/fs/operations';

import { loadTrack } from '../features/library/library';
import { canDecode } from '../features/library/probe';
import type { Catalogue } from '../shared/catalogue';
import { playOptions, provideEngine } from '../shared/playback';
import { saveQueue } from '../shared/store';

import { fakeEngine, song } from './testing';
import { useOpenRequest } from './useOpenRequest';
import { useSessionPersistence } from './useSessionPersistence';

vi.mock('../features/library/library', () => ({ loadTrack: vi.fn() }));
vi.mock('../features/library/probe', () => ({ canDecode: vi.fn() }));
vi.mock('@/system/fs/operations', () => ({ reportError: vi.fn() }));
vi.mock('@/stores/notifications', () => ({ notify: vi.fn() }));

const one = song('One');
const two = song('Two');
const other = song('Other', 'Another Album');

const catalogue = (loading = false): Catalogue => ({
  all: [one, two, other],
  driving: [],
  local: [one, two, other],
  byPath: new Map(),
  folder: '/home/me/Music',
  loading,
});
const stable = catalogue();

const waiting = () => {
  const { queue, order } = usePlayerStore.getState();
  return order.map((i) => queue[i]?.title);
};
const playingOldQueue = () => {
  usePlayerStore.setState({ shuffle: false });
  playTracks([song('Old A', 'Old'), song('Old B', 'Old'), song('Old C', 'Old')], 1, playOptions());
};

beforeAll(() => provideEngine(fakeEngine()));

beforeEach(() => {
  vi.mocked(canDecode).mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  stop();
  vi.mocked(loadTrack).mockReset();
  vi.mocked(notify).mockClear();
  vi.mocked(reportError).mockClear();
});

describe('useOpenRequest', () => {
  it('waits for the library, then plays the file with the rest of its album', () => {
    const args = { path: two.path };
    const { rerender } = renderHook(({ c }) => useOpenRequest(args, c), {
      initialProps: { c: catalogue(true) },
    });
    expect(currentTrack()).toBeNull();
    rerender({ c: catalogue() });
    expect(currentTrack()?.path).toBe(two.path);
    expect(usePlayerStore.getState().queue.map((t) => t.path)).toEqual([one.path, two.path]);
  });

  it('reads a file from outside the library', async () => {
    const outside = song('Outside');
    vi.mocked(loadTrack).mockResolvedValue(outside);
    renderHook(() => useOpenRequest({ path: outside.path }, stable));
    await waitFor(() => expect(currentTrack()?.path).toBe(outside.path));
  });

  it('takes a new request for the same file as a new request', () => {
    const c = catalogue();
    const { rerender } = renderHook(({ args }) => useOpenRequest(args, c), {
      initialProps: { args: { path: two.path } },
    });
    stop();
    rerender({ args: { path: two.path } });
    expect(currentTrack()?.path).toBe(two.path);
  });

  it('plays the file now and keeps the queue waiting behind it', async () => {
    playingOldQueue();
    renderHook(() => useOpenRequest({ path: other.path }, stable));
    await waitFor(() => expect(currentTrack()?.path).toBe(other.path));
    expect(waiting()).toEqual(['Old A', 'Old B', 'Other', 'Old C']);
    expect(usePlayerStore.getState().status).toBe('loading');
  });

  it('leaves the queue and the song alone when the file is broken', async () => {
    playingOldQueue();
    const before = usePlayerStore.getState();
    vi.mocked(canDecode).mockResolvedValue(false);
    renderHook(() => useOpenRequest({ path: other.path }, stable));
    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Can’t play this song' }),
      ),
    );
    const after = usePlayerStore.getState();
    expect(after.order).toBe(before.order);
    expect(after.position).toBe(before.position);
    expect(currentTrack()?.title).toBe('Old B');
  });

  it('leaves the queue alone when the file is missing', async () => {
    playingOldQueue();
    vi.mocked(loadTrack).mockResolvedValue(null);
    renderHook(() => useOpenRequest({ path: '/home/me/gone.mp3' }, stable));
    await waitFor(() => expect(reportError).toHaveBeenCalled());
    expect(currentTrack()?.title).toBe('Old B');
  });

  it('carries on with the song already loaded rather than queueing it twice', async () => {
    playTracks([one, two], 0, playOptions());
    usePlayerStore.setState({ status: 'paused' });
    const { unmount } = renderHook(() => useOpenRequest({ path: one.path }, stable));
    await waitFor(() => expect(usePlayerStore.getState().order).toEqual([0, 1]));
    unmount();
    expect(canDecode).not.toHaveBeenCalledWith(one.path);
    expect(currentTrack()?.path).toBe(one.path);
  });

  it('goes with the latest request when two files arrive together', async () => {
    playingOldQueue();
    let finish: (playable: boolean) => void = () => undefined;
    vi.mocked(canDecode).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { rerender } = renderHook(({ args }) => useOpenRequest(args, stable), {
      initialProps: { args: { path: other.path } },
    });
    await waitFor(() => expect(canDecode).toHaveBeenCalled());
    rerender({ args: { path: two.path } });
    await waitFor(() => expect(currentTrack()?.path).toBe(two.path));
    finish(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(currentTrack()?.path).toBe(two.path);
    expect(waiting()).not.toContain('Other');
  });

  it('adds a file asked for at launch to the queue left behind', async () => {
    saveQueue({ paths: [one.path, two.path], order: [0, 1], position: 1, time: 42 });
    const c = { ...stable, byPath: new Map([one, two].map((t) => [t.path, t])) };
    renderHook(() => {
      useSessionPersistence(c);
      useOpenRequest({ path: other.path }, c);
    });
    await waitFor(() => expect(currentTrack()?.path).toBe(other.path));
    expect(waiting()).toEqual(['One', 'Two', 'Other']);
  });

  it('takes a queue from another app without asking the browser first', () => {
    playTracks([song('Episode')], 0, { owner: 'podcasts', engine: fakeEngine() });
    renderHook(() => useOpenRequest({ path: two.path }, stable));
    expect(currentTrack()?.path).toBe(two.path);
  });
});
