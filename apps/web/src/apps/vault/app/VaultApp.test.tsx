import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';
import { confirm } from '@/stores/dialogs';
import { fs } from '@/system/fs';

import { preloadNoteEditor } from '../features/editor/preload';
import { stubEditorLayout, typeInEditor } from '../features/editor/testing';
import { FakeIo } from '../shared/data/fake-io';
import { forgetRememberedVault } from '../shared/data/VaultIndex';
import { realIo } from '../shared/io';

import VaultApp from './VaultApp';

vi.mock('../shared/io', () => ({ realIo: {} }));
vi.mock('@/stores/dialogs', () => ({ confirm: vi.fn() }));

const NOTES = '/home/me/Documents/My Notes';

let guard: (() => Promise<boolean>) | null = null;

const handle = {
  id: 'w',
  focused: true,
  setTitle: vi.fn(),
  startDrag: vi.fn(),
  toggleMaximize: vi.fn(),
  setCloseGuard: (next: () => Promise<boolean>) => {
    guard = next;
    return () => {
      guard = null;
    };
  },
} as unknown as WindowHandle;

function useIo(tree: Record<string, string>) {
  const io = new FakeIo(tree);
  Object.assign(realIo, {
    stat: io.stat.bind(io),
    list: io.list.bind(io),
    read: io.read.bind(io),
    write: io.write.bind(io),
    onChange: io.onChange.bind(io),
  });
  return io;
}

const app = (path?: string) => (
  <WindowContext.Provider value={handle}>
    <VaultApp windowId="w" args={path ? { path } : undefined} />
  </WindowContext.Provider>
);

beforeEach(() => {
  localStorage.clear();
  forgetRememberedVault();
  vi.spyOn(fs, 'home').mockReturnValue('/home/me');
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
  // Tests that open the editor shouldn't race the first load of its code.
  await preloadNoteEditor();
});

afterEach(cleanup);

describe('VaultApp', () => {
  it('opens My Notes when it isn’t told otherwise', async () => {
    useIo({ [`${NOTES}/.obsidian/app.json`]: '{}', [`${NOTES}/Hello.md`]: 'Hi' });
    render(app());
    expect(await screen.findByRole('treeitem', { name: /Hello/ })).toBeInTheDocument();
  });

  it('opens a note it’s pointed at, in the vault around it', async () => {
    useIo({
      '/v/.obsidian/app.json': '{}',
      '/v/Deep/Note.md': 'Deep words',
      '/v/Other.md': 'x',
    });
    render(app('/v/Deep/Note.md'));
    expect(await screen.findByText('Deep words')).toBeInTheDocument();
    expect(await screen.findByRole('treeitem', { name: /Other/ })).toBeInTheDocument();
  });

  it('moves to another vault when launched again, saving what’s typed first', async () => {
    const io = useIo({
      '/a/.obsidian/app.json': '{}',
      '/a/One.md': 'First',
      '/b/.obsidian/app.json': '{}',
      '/b/Two.md': 'Second',
    });
    const { rerender } = render(app('/a/One.md'));
    await screen.findByText('First');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const editor = await screen.findByRole('textbox', { name: 'Note text' });
    typeInEditor(editor, 'Typed');

    rerender(app('/b/Two.md'));
    expect(await screen.findByText('Second')).toBeInTheDocument();
    expect(io.text('/a/One.md')).toBe('Typed');
  });

  it('says what’s wrong instead of waiting for ever when it can’t look at the path', async () => {
    useIo({});
    vi.spyOn(realIo, 'stat').mockRejectedValue(new Error('no machine'));
    render(app('/v/N.md'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Opening the vault' })).not.toBeInTheDocument();
  });

  it('saves on closing', async () => {
    const io = useIo({ '/v/.obsidian/app.json': '{}', '/v/N.md': 'Old' });
    render(app('/v/N.md'));
    await screen.findByText('Old');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const editor = await screen.findByRole('textbox', { name: 'Note text' });
    typeInEditor(editor, 'Kept');
    await waitFor(() => expect(guard).not.toBeNull());
    expect(await guard?.()).toBe(true);
    expect(io.text('/v/N.md')).toBe('Kept');
  });

  it('asks before closing would lose what couldn’t be saved', async () => {
    vi.mocked(confirm).mockResolvedValue(false);
    const io = useIo({ '/v/.obsidian/app.json': '{}', '/v/N.md': 'Old' });
    render(app('/v/N.md'));
    await screen.findByText('Old');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const editor = await screen.findByRole('textbox', { name: 'Note text' });
    io.failWrites = true;
    typeInEditor(editor, 'Stuck');
    expect(await guard?.()).toBe(false);
    expect(confirm).toHaveBeenCalled();
  });
});
