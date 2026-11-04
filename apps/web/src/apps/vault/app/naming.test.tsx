import { EditorView } from '@codemirror/view';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { preloadNoteEditor } from '../features/editor/preload';
import { stubEditorLayout, typeInEditor } from '../features/editor/testing';
import { FakeIo } from '../shared/data/fake-io';
import { forgetRememberedVault } from '../shared/data/VaultIndex';
import type * as Ops from '../shared/ops';

import { useEngine } from './useEngine';
import { Workspace } from './Workspace';

// ops.ts works on the desktop's filesystem; here the same thing happens to the fake one.
const moves = vi.hoisted(() => ({
  rename: null as ((rel: string, name: string) => string | null) | null,
  // Left unset, a new note arrives as soon as it's asked for.
  createNote: null as (() => Promise<string | null>) | null,
}));
vi.mock('../shared/ops', async (actual) => ({
  ...(await actual<typeof Ops>()),
  renameProblem: () => Promise.resolve(null),
  createNote: () => moves.createNote?.() ?? Promise.resolve(null),
  renameEntry: (_root: string, rel: string, name: string) =>
    Promise.resolve(moves.rename?.(rel, name) ?? null),
}));

const TREE = {
  '/v/.obsidian/app.json': '{}',
  '/v/Alpha.md': 'Some words in a note\n',
  '/v/Beta.md': 'Beta body\n',
};

function Harness({ io }: { io: FakeIo }) {
  const engine = useEngine('/v', io);
  return engine ? (
    <Workspace engine={engine} request={null} onOpenVault={() => Promise.resolve()} />
  ) : null;
}

function open() {
  const io = new FakeIo(TREE);
  moves.createNote = null;
  moves.rename = (rel, name) => {
    const text = io.text(`/v/${rel}`) ?? '';
    io.remove(`/v/${rel}`);
    const next = `${name}.md`;
    io.put(`/v/${next}`, text);
    return next;
  };
  const handle = {
    id: 'w',
    focused: true,
    setTitle: vi.fn(),
    close: vi.fn(),
    minimize: vi.fn(),
    toggleMaximize: vi.fn(),
    startDrag: vi.fn(),
    setCloseGuard: () => () => undefined,
  } as unknown as WindowHandle;
  render(
    <StrictMode>
      <WindowContext.Provider value={handle}>
        <Harness io={io} />
      </WindowContext.Provider>
    </StrictMode>,
  );
  return io;
}

const noteRow = (name: string) => screen.findByRole('treeitem', { name: new RegExp(name) });

/** The note's editor, once StrictMode's second mount has settled. */
async function noteBox() {
  await screen.findByRole('textbox', { name: 'Note text' });
  return screen.getByRole('textbox', { name: 'Note text' });
}

function renameTo(name: string) {
  const title = screen.getByRole('textbox', { name: 'Note title' });
  act(() => title.focus());
  fireEvent.change(title, { target: { value: name } });
  fireEvent.keyDown(title, { key: 'Enter' });
}

async function editing(name: string) {
  fireEvent.click(await noteRow(name));
  await screen.findByRole('textbox', { name: 'Note title' });
  fireEvent.keyDown(window, { code: 'KeyE', metaKey: true });
  const box = await noteBox();
  const view = EditorView.findFromDOM(box);
  if (!view) throw new Error('Not an editor');
  return { box, view };
}

beforeEach(() => {
  localStorage.clear();
  forgetRememberedVault();
  Element.prototype.scrollIntoView = vi.fn();
  const observer = class {
    observe() {
      return undefined;
    }
    unobserve() {
      return undefined;
    }
    disconnect() {
      return undefined;
    }
  };
  vi.stubGlobal('ResizeObserver', observer);
  vi.stubGlobal('IntersectionObserver', observer);
});

beforeAll(async () => {
  stubEditorLayout();
  await preloadNoteEditor();
});

afterEach(cleanup);

/** Asks for a new note, which then doesn't arrive until told to. */
function newNote(io: FakeIo) {
  let arrive: (rel: string | null) => void = () => undefined;
  moves.createNote = () =>
    new Promise((resolve) => {
      arrive = (rel) => {
        if (rel) io.put(`/v/${rel}`, '');
        resolve(rel);
      };
    });
  fireEvent.keyDown(window, { code: 'KeyN', altKey: true, shiftKey: true });
  return async (rel: string | null) => {
    await act(async () => {
      arrive(rel);
      await Promise.resolve();
    });
  };
}

const held = () => document.querySelector<HTMLTextAreaElement>('[data-typing-hold]');
const titleField = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note title' });

describe('naming a note', () => {
  it('keeps the same editor, caret and undo through a rename', async () => {
    const io = open();
    const { box, view } = await editing('Alpha');
    act(() => view.dispatch({ selection: { anchor: 5 } }));

    renameTo('Renamed');
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Note title' })).toHaveValue('Renamed'),
    );

    expect(screen.getByRole('textbox', { name: 'Note text' })).toBe(box);
    expect(box.isConnected).toBe(true);
    expect(view.state.selection.main.anchor).toBe(5);

    typeInEditor(box, 'typed after the rename');
    await waitFor(() => expect(io.text('/v/Renamed.md')).toBe('typed after the rename'), {
      timeout: 2000,
    });
    expect(io.files.has('/v/Alpha.md')).toBe(false);
  });

  it('catches what’s typed while a new note is being made', async () => {
    const io = open();
    const { box } = await editing('Alpha');
    const arrive = newNote(io);

    const field = held();
    expect(document.activeElement).toBe(field);
    if (field) field.value = 'Half a na';
    await arrive('Untitled.md');

    await waitFor(() => expect(titleField()).toHaveValue('Half a na'));
    expect(document.activeElement).toBe(titleField());
    expect(held()).toBeNull();
    expect(box.isConnected).toBe(false);
    expect(io.text('/v/Alpha.md')).toBe(TREE['/v/Alpha.md']);
  });

  it('names the note and starts it, when all of that was typed before it arrived', async () => {
    const io = open();
    await editing('Alpha');
    const arrive = newNote(io);

    const field = held();
    if (field) field.value = 'Shopping\nFirst line';
    await arrive('Untitled.md');

    await waitFor(() => expect(io.text('/v/Shopping.md')).toBe('First line'), { timeout: 2000 });
    expect(titleField()).toHaveValue('Shopping');
    const view = EditorView.findFromDOM(await noteBox());
    expect(view?.state.doc.toString()).toBe('First line');
    expect(view?.state.selection.main.anchor).toBe('First line'.length);
    expect(io.text('/v/Alpha.md')).toBe(TREE['/v/Alpha.md']);
  });

  it('offers the name to type over when nothing was typed in the wait', async () => {
    const io = open();
    await editing('Alpha');
    const arrive = newNote(io);
    await arrive('Untitled.md');

    await waitFor(() => expect(titleField()).toHaveValue('Untitled'));
    const title = titleField();
    expect(document.activeElement).toBe(title);
    expect(title.selectionStart).toBe(0);
    expect(title.selectionEnd).toBe('Untitled'.length);
  });

  it('gives the keyboard back if the note can’t be made', async () => {
    const io = open();
    const { box } = await editing('Alpha');
    act(() => box.focus());
    const arrive = newNote(io);
    expect(document.activeElement).toBe(held());

    await arrive(null);
    expect(held()).toBeNull();
    expect(document.activeElement).toBe(box);
  });

  it('still gives another note its own editor', async () => {
    open();
    const { box } = await editing('Alpha');
    fireEvent.click(await noteRow('Beta'));
    await waitFor(() => expect(box.isConnected).toBe(false));
  });
});
