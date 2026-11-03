// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { currentTrack, stop, usePlayerStore } from '@/stores/player';

import { loadTrack } from '../features/library/library';
import type { Catalogue } from '../shared/catalogue';
import { provideEngine } from '../shared/playback';

import { fakeEngine, song } from './testing';
import { useOpenRequest } from './useOpenRequest';

vi.mock('../features/library/library', () => ({ loadTrack: vi.fn() }));
vi.mock('@/system/fs/operations', () => ({ reportError: vi.fn() }));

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

beforeAll(() => provideEngine(fakeEngine()));

afterEach(() => {
  cleanup();
  stop();
  vi.mocked(loadTrack).mockReset();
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

  it('says when nothing was asked for', () => {
    const { result } = renderHook(() => useOpenRequest(undefined, stable));
    expect(result.current).toBe(false);
  });
});

const stable = catalogue();
