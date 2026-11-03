import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FileEntry, FsChanges } from '../vm/worker/types';

const { call, listeners } = vi.hoisted(() => ({
  call: vi.fn(),
  listeners: [] as ((changes: FsChanges) => void)[],
}));

vi.mock('../vm/machine', () => ({
  machine: {
    call,
    events: { on: (_: string, listener: (changes: FsChanges) => void) => listeners.push(listener) },
  },
}));

import { prefetchFolders, useDirectory } from '.';
import { listingCache } from './listing-cache';

const folder = (path: string, id = 1) =>
  ({ id, name: path.slice(path.lastIndexOf('/') + 1), path, type: 'directory' }) as FileEntry;

/** A worker that answers only when told to. */
function holdAnswers() {
  const answers: Record<string, (entries: FileEntry[]) => void> = {};
  call.mockImplementation(
    (_: string, path: string) =>
      new Promise((resolve) => {
        answers[path] = resolve;
      }),
  );
  return answers;
}

/** Does something, and lets React take in what follows from it. */
const settle = (step: () => void) =>
  act(() => {
    step();
    return Promise.resolve();
  });

describe('useDirectory', () => {
  beforeEach(() => {
    listingCache.clear();
    call.mockReset();
  });
  afterEach(cleanup);

  it('says it is loading, rather than empty, until the answer comes', async () => {
    const answers = holdAnswers();
    const { result } = renderHook(() => useDirectory('/a'));
    expect(result.current).toMatchObject({ loading: true, entries: [], error: null });
    await settle(() => answers['/a']?.([]));
    expect(result.current).toMatchObject({ loading: false, entries: [] });
  });

  it("doesn't show one folder's files under the next folder's name", async () => {
    const answers = holdAnswers();
    const { result, rerender } = renderHook(({ path }) => useDirectory(path), {
      initialProps: { path: '/a' },
    });
    await settle(() => answers['/a']?.([folder('/a/x')]));
    rerender({ path: '/b' });
    expect(result.current).toMatchObject({ loading: true, entries: [] });
  });

  it('draws a folder it has seen at once, and then takes the news', async () => {
    const answers = holdAnswers();
    listingCache.set('/a', [folder('/a/old')]);
    const { result } = renderHook(() => useDirectory('/a'));
    expect(result.current.loading).toBe(false);
    expect(result.current.entries.map((e) => e.name)).toEqual(['old']);
    await settle(() => answers['/a']?.([folder('/a/new', 2)]));
    expect(result.current.entries.map((e) => e.name)).toEqual(['new']);
  });

  it('forgets a folder it may no longer read, and says why', async () => {
    call.mockRejectedValue(new Error('No permission'));
    listingCache.set('/a', [folder('/a/secret')]);
    const { result } = renderHook(() => useDirectory('/a'));
    await waitFor(() => expect(result.current.error).toBe('No permission'));
    expect(result.current.entries).toEqual([]);
    expect(listingCache.has('/a')).toBe(false);
  });

  it('does nothing without a path', () => {
    const { result } = renderHook(() => useDirectory(null));
    expect(call).not.toHaveBeenCalled();
    expect(result.current.entries).toEqual([]);
  });

  it('keeps the same list when nothing changed, so nothing redraws', async () => {
    const entries = [folder('/a/x')];
    listingCache.set('/a', entries);
    call.mockResolvedValue([{ ...entries[0] }]);
    const { result } = renderHook(() => useDirectory('/a'));
    await waitFor(() => expect(result.current.entries).toBe(entries));
    expect(call).toHaveBeenCalled();
  });

  it('reads the folder again when it changes', async () => {
    call.mockResolvedValue([]);
    renderHook(() => useDirectory('/a'));
    await waitFor(() => expect(call).toHaveBeenCalledTimes(1));
    await settle(() => {
      for (const listener of listeners) listener({ dirs: ['/a'], files: [] });
    });
    expect(call).toHaveBeenCalledTimes(2);
  });
});

describe('prefetchFolders', () => {
  beforeEach(() => {
    listingCache.clear();
    call.mockReset();
  });

  it('remembers the folders it reads, going down as far as asked', async () => {
    call.mockImplementation((_: string, path: string) =>
      Promise.resolve(path === '/home' ? [folder('/home/a'), folder('/home/.hidden', 2)] : []),
    );
    prefetchFolders(['/home'], 1);
    await waitFor(() => expect(listingCache.has('/home/a')).toBe(true));
    expect(listingCache.has('/home')).toBe(true);
    expect(listingCache.has('/home/.hidden')).toBe(false);
  });

  it('leaves out folders it cannot read, and carries on', async () => {
    call.mockImplementation((_: string, path: string) =>
      path === '/locked' ? Promise.reject(new Error('No')) : Promise.resolve([]),
    );
    prefetchFolders(['/locked', '/open']);
    await waitFor(() => expect(listingCache.has('/open')).toBe(true));
    expect(listingCache.has('/locked')).toBe(false);
  });
});
