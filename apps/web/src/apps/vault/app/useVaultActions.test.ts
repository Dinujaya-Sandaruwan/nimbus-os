import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useNotificationsStore } from '@/stores/notifications';

import { DocumentStore } from '../shared/data/DocumentStore';
import { FakeIo } from '../shared/data/fake-io';
import { VaultIndex } from '../shared/data/VaultIndex';
import type * as Ops from '../shared/ops';

import type { Engine } from './useEngine';
import { useVaultActions } from './useVaultActions';

// ops.ts works on the desktop's filesystem; here the same thing happens to the fake one.
const moves = vi.hoisted(() => ({
  rename: null as ((rel: string, name: string) => string | null) | null,
  move: null as ((rel: string, folder: string) => string | null) | null,
}));
vi.mock('../shared/ops', async (actual) => ({
  ...(await actual<typeof Ops>()),
  renameEntry: (_root: string, rel: string, name: string) =>
    Promise.resolve(moves.rename?.(rel, name) ?? null),
  moveEntry: (_root: string, rel: string, folder: string) =>
    Promise.resolve(moves.move?.(rel, folder) ?? null),
}));

async function setup(tree: Record<string, string>) {
  const io = new FakeIo({ '/v/.obsidian/app.json': '{}', ...tree });
  const index = new VaultIndex('/v', io);
  const store = new DocumentStore('/v', io, {
    onRead: (rel, text, entry) => index.ingest(rel, text, entry),
  });
  index.start();
  await index.whenListed();
  moves.rename = (rel, name) => {
    const text = io.text(`/v/${rel}`) ?? '';
    io.remove(`/v/${rel}`);
    const next = `${name}.md`;
    io.put(`/v/${next}`, text);
    return next;
  };
  moves.move = (rel, folder) => {
    const text = io.text(`/v/${rel}`) ?? '';
    io.remove(`/v/${rel}`);
    const next = `${folder}/${rel}`;
    io.put(`/v/${next}`, text);
    return next;
  };
  const engine: Engine = { root: '/v', io, index, store };
  const onMoved = vi.fn();
  const onExpandFolder = vi.fn();
  const setTabs = vi.fn();
  const { result } = renderHook(() =>
    useVaultActions(engine, {
      setTabs,
      track: (work) => work,
      onSearch: vi.fn(),
      onExpandFolder,
      onMoved,
    }),
  );
  return { io, store, onMoved, onExpandFolder, setTabs, tree: result.current.tree };
}

const toasts = () => useNotificationsStore.getState().items.map(({ title }) => title);

beforeEach(() => {
  useNotificationsStore.setState({ items: [], banners: [] });
});
afterEach(() => {
  moves.rename = null;
});

describe('renaming a note', () => {
  it('updates the notes that link to it and says how many', async () => {
    const { io, tree, onMoved } = await setup({
      '/v/Old.md': 'text',
      '/v/A.md': '[[Old]]',
      '/v/B.md': 'see [[Old|that]]',
      '/v/C.md': 'no links',
    });

    await act(() => tree.rename('Old.md', 'New', false));

    expect(io.text('/v/A.md')).toBe('[[New]]');
    expect(io.text('/v/B.md')).toBe('see [[New|that]]');
    expect(io.text('/v/C.md')).toBe('no links');
    expect(onMoved).toHaveBeenCalledWith('Old.md', 'New.md');
    expect(toasts()).toEqual(['Updated links in 2 notes']);
  });

  it('says nothing when no note linked to it', async () => {
    const { tree, onMoved } = await setup({ '/v/Old.md': 'text', '/v/A.md': 'no links' });
    await act(() => tree.rename('Old.md', 'New', false));
    await waitFor(() => expect(onMoved).toHaveBeenCalled());
    expect(toasts()).toEqual([]);
  });

  it('leaves links alone in a vault set not to update them, and says so', async () => {
    const { io, tree } = await setup({
      '/v/.obsidian/app.json': '{"alwaysUpdateLinks":false}',
      '/v/Old.md': 'text',
      '/v/A.md': '[[Old]]',
    });
    await act(() => tree.rename('Old.md', 'New', false));
    expect(io.text('/v/A.md')).toBe('[[Old]]');
    expect(toasts()).toEqual(['1 note still links to the old name']);
  });

  it('changes nothing if the rename itself didn’t happen', async () => {
    const { io, tree, onMoved } = await setup({ '/v/Old.md': 'text', '/v/A.md': '[[Old]]' });
    moves.rename = () => null;
    await act(() => tree.rename('Old.md', 'New', false));
    expect(io.text('/v/A.md')).toBe('[[Old]]');
    expect(onMoved).not.toHaveBeenCalled();
  });
});

describe('dragging a note to another folder', () => {
  it('fixes what a move breaks, and opens the folder it went into', async () => {
    const { io, tree, onMoved, onExpandFolder } = await setup({
      '/v/Me.md': '[[./Other]]',
      '/v/Other.md': 'see [Me](Me.md) and [[Me]]',
      '/v/Sub/x.md': 'x',
    });
    await act(() => tree.move('Me.md', 'Sub', false));
    expect(io.text('/v/Sub/Me.md')).toBe('[[../Other]]');
    // A bare name finds it anywhere, so only one of the other note's links had to change.
    expect(io.text('/v/Other.md')).toBe('see [Me](Me.md) and [[Me]]');
    expect(onMoved).toHaveBeenCalledWith('Me.md', 'Sub/Me.md');
    expect(onExpandFolder).toHaveBeenCalledWith('Sub');
    expect(toasts()).toEqual(['Updated links in 1 note']);
  });
});
