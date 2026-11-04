import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useNotificationsStore } from '@/stores/notifications';
import { launchApp } from '@/system/launch';

import { activeTab, NO_TABS, openNote, type TabsState } from '../features/tabs/tabs';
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
  create: null as ((target: string) => string | null) | null,
  createNote: null as (() => string | null) | null,
  trash: null as ((rel: string) => string | null) | null,
  restore: null as ((trashed: string) => string | null) | null,
}));
vi.mock('@/system/launch', () => ({ launchApp: vi.fn() }));
vi.mock('../shared/ops', async (actual) => ({
  ...(await actual<typeof Ops>()),
  renameProblem: () => Promise.resolve(null),
  createNote: () => Promise.resolve(moves.createNote?.() ?? null),
  trashEntry: (_root: string, rel: string) => Promise.resolve(moves.trash?.(rel) ?? null),
  restoreEntry: (_root: string, trashed: string) =>
    Promise.resolve(moves.restore?.(trashed) ?? null),
  renameEntry: (_root: string, rel: string, name: string) =>
    Promise.resolve(moves.rename?.(rel, name) ?? null),
  moveEntry: (_root: string, rel: string, folder: string) =>
    Promise.resolve(moves.move?.(rel, folder) ?? null),
  createLinkedNote: (_root: string, target: string) =>
    Promise.resolve(moves.create?.(target) ?? null),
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
  const onNameNote = vi.fn();
  const { result } = renderHook(() =>
    useVaultActions(engine, {
      setTabs,
      track: (work) => work,
      onSearch: vi.fn(),
      onExpandFolder,
      onMoved,
      onNameNote,
      onMakingNote: vi.fn(() => Promise.resolve()),
      onNoteFailed: vi.fn(),
    }),
  );
  moves.create = (target) => {
    const next = `${target}.md`;
    io.put(`/v/${next}`, '');
    return next;
  };
  return {
    io,
    store,
    onMoved,
    onExpandFolder,
    setTabs,
    onNameNote,
    newNoteIn: result.current.newNoteIn,
    tree: result.current.tree,
    nav: result.current.nav,
  };
}

const toasts = () => useNotificationsStore.getState().items.map(({ title }) => title);

beforeEach(() => {
  useNotificationsStore.setState({ items: [], banners: [] });
});
afterEach(() => {
  moves.rename = null;
});

describe('making a note', () => {
  it('offers a name to be typed only when it wasn’t given one', async () => {
    const { newNoteIn, onNameNote, io } = await setup({ '/v/Here.md': 'text' });
    moves.createNote = () => {
      io.put('/v/Untitled.md', '');
      return 'Untitled.md';
    };
    await newNoteIn('');
    expect(onNameNote).toHaveBeenCalledWith('Untitled.md');
    onNameNote.mockClear();
    await newNoteIn('', 'Named.md');
    expect(onNameNote).not.toHaveBeenCalled();
    moves.createNote = null;
  });
});

describe('showing something in Files', () => {
  beforeEach(() => {
    vi.mocked(launchApp).mockClear();
  });

  it('opens the folder a note is in and picks the note out', async () => {
    const { tree } = await setup({ '/v/Sub/Here.md': 'text' });
    tree.reveal('Sub/Here.md');
    expect(launchApp).toHaveBeenCalledWith('files', { path: '/v/Sub', select: '/v/Sub/Here.md' });
  });

  it('opens a folder itself, and the vault with no path', async () => {
    const { tree } = await setup({ '/v/Sub/Here.md': 'text' });
    tree.reveal('Sub', true);
    expect(launchApp).toHaveBeenLastCalledWith('files', { path: '/v/Sub' });
    tree.reveal('');
    expect(launchApp).toHaveBeenLastCalledWith('files', { path: '/v' });
  });
});

describe('moving a note to the Trash', () => {
  afterEach(() => {
    moves.trash = null;
    moves.restore = null;
  });

  function binning(io: Awaited<ReturnType<typeof setup>>['io']) {
    moves.trash = (rel) => {
      io.remove(`/v/${rel}`);
      return rel;
    };
    moves.restore = vi.fn((trashed: string) => {
      io.put(`/v/${trashed}`, 'back');
      return trashed;
    });
  }

  const offer = () => useNotificationsStore.getState().items[0];

  it('says so, and clicking that puts the note back and opens it, once', async () => {
    const { io, tree, setTabs } = await setup({ '/v/Here.md': 'text' });
    binning(io);
    await tree.trash('Here.md', false);
    expect(offer()?.title).toBe('“Here” moved to the Trash');
    setTabs.mockClear();

    offer()?.onClick?.();
    offer()?.onClick?.();
    await vi.waitFor(() => expect(setTabs).toHaveBeenCalled());
    expect(moves.restore).toHaveBeenCalledTimes(1);
    expect(io.text('/v/Here.md')).toBe('back');
  });

  it('leaves the tab and says nothing more when it didn’t go', async () => {
    const { tree, setTabs } = await setup({ '/v/Here.md': 'text' });
    moves.trash = () => null;
    setTabs.mockClear();
    await tree.trash('Here.md', false);
    expect(setTabs).not.toHaveBeenCalled();
    expect(offer()).toBeUndefined();
  });
});

describe('following a link', () => {
  /** What the tabs come to, from one note being read, once the link has been followed. */
  function tabsAfter(setTabs: ReturnType<typeof vi.fn>) {
    const start = openNote(NO_TABS, 'Here.md');
    return setTabs.mock.calls.reduce<TabsState>(
      (state, [update]) => (update as (from: TabsState) => TabsState)(state),
      start,
    );
  }

  it('opens a note that’s there just as it was', async () => {
    const { nav, setTabs } = await setup({ '/v/Here.md': '[[There]]', '/v/There.md': 'text' });
    await act(() => nav.follow('There', 'Here.md'));
    expect(activeTab(tabsAfter(setTabs))).toMatchObject({ rel: 'There.md', mode: 'read' });
  });

  it('opens one it had to make ready for writing', async () => {
    const { io, nav, setTabs } = await setup({ '/v/Here.md': '[[Missing]]' });
    await act(() => nav.follow('Missing', 'Here.md'));
    expect(io.text('/v/Missing.md')).toBe('');
    expect(activeTab(tabsAfter(setTabs))).toMatchObject({ rel: 'Missing.md', mode: 'edit' });
  });

  it('keeps to a new tab when that’s what was asked for', async () => {
    const { nav, setTabs } = await setup({ '/v/Here.md': '[[Missing]]' });
    await act(() => nav.follow('Missing', 'Here.md', { newTab: true }));
    const tabs = tabsAfter(setTabs);
    expect(tabs.tabs.map(({ rel, mode }) => [rel, mode])).toEqual([
      ['Here.md', 'read'],
      ['Missing.md', 'edit'],
    ]);
  });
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

  it('still renames when typing carries on during the save before it', async () => {
    const { io, tree, store, onMoved } = await setup({ '/v/Old.md': 'text' });
    await store.open('Old.md');
    store.edit('Old.md', 'first');
    const renaming = tree.rename('Old.md', 'New', false);
    store.edit('Old.md', 'first and more');
    await act(() => renaming);
    expect(onMoved).toHaveBeenCalledWith('Old.md', 'New.md');
    expect(toasts()).toEqual([]);
    await waitFor(() => expect(io.text('/v/New.md')).toBe('first and more'), { timeout: 2000 });
    expect(io.files.has('/v/Old.md')).toBe(false);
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
