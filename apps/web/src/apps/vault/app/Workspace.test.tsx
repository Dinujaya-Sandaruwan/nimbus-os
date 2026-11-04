import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';
import { fs, type FileEntry } from '@/system/fs';

import { preloadNoteEditor } from '../features/editor/preload';
import { stubEditorLayout, typeInEditor } from '../features/editor/testing';
import { FakeIo } from '../shared/data/fake-io';
import { forgetRememberedVault } from '../shared/data/VaultIndex';

import { useEngine } from './useEngine';
import { Workspace } from './Workspace';

const ROOT = '/v';

const TREE = {
  '/v/.obsidian/app.json': '{}',
  '/v/Alpha.md': '# Alpha heading\n\nGo to [[Beta]].\n\n- [ ] do it\n\n#topic\n',
  '/v/Beta.md': 'Beta body\n',
};

const setTitle = vi.fn();

function Harness({ io }: { io: FakeIo }) {
  const engine = useEngine(ROOT, io);
  return engine ? (
    <Workspace engine={engine} request={null} onOpenVault={() => Promise.resolve()} />
  ) : null;
}

/** In StrictMode, as the desktop is, so that everything is mounted, unmounted and mounted again. */
function open(tree: Record<string, string> = TREE) {
  const io = new FakeIo(tree);
  const handle = {
    id: 'w',
    focused: true,
    setTitle,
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

/**
 * The note's editor, once it's settled. The first time its code loads, StrictMode's second
 * mount comes a moment after the first appears, and the first is what would be found.
 */
async function noteBox() {
  await screen.findByRole('textbox', { name: 'Note text' });
  return screen.getByRole('textbox', { name: 'Note text' });
}

beforeEach(() => {
  localStorage.clear();
  forgetRememberedVault();
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {
        return undefined;
      }
      disconnect() {
        return undefined;
      }
    },
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {
        return undefined;
      }
      disconnect() {
        return undefined;
      }
      unobserve() {
        return undefined;
      }
    },
  );
});

beforeAll(async () => {
  stubEditorLayout();
  // Tests that open the editor shouldn't race the first load of its code.
  await preloadNoteEditor();
});

afterEach(cleanup);

describe('Workspace', () => {
  it('opens a note from the tree, and names the window after it', async () => {
    open();
    fireEvent.click(await noteRow('Alpha'));
    expect(await screen.findByRole('heading', { name: 'Alpha heading' })).toBeInTheDocument();
    expect(setTitle).toHaveBeenCalledWith('Alpha');
    expect(screen.getByRole('tab', { name: /Alpha/ })).toBeInTheDocument();
  });

  it('shows the home pane in a new tab, and a note opened next takes that tab', async () => {
    open();
    fireEvent.click(await noteRow('Alpha'));
    await screen.findByRole('heading', { name: 'Alpha heading' });

    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    expect(screen.getByRole('tab', { name: 'New tab' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('heading', { name: 'Alpha heading' })).not.toBeInTheDocument();

    fireEvent.click(await noteRow('Beta'));
    await screen.findByText('Beta body');
    expect(screen.queryByRole('tab', { name: 'New tab' })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('tablist', { name: 'Open notes' })).getAllByRole('tab'),
    ).toHaveLength(2);
  });

  it('saves what’s typed to the file, after switching to editing with the keyboard', async () => {
    const io = open();
    fireEvent.click(await noteRow('Beta'));
    await screen.findByText('Beta body');
    fireEvent.keyDown(window, { code: 'KeyE', metaKey: true });
    const editor = await noteBox();
    typeInEditor(editor, 'New words\n');
    await waitFor(() => expect(io.text('/v/Beta.md')).toBe('New words\n'), { timeout: 3000 });
  });

  it('saves straight away on Cmd+S', async () => {
    const io = open();
    fireEvent.click(await noteRow('Beta'));
    await screen.findByText('Beta body');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const editor = await noteBox();
    typeInEditor(editor, 'Now');
    fireEvent.keyDown(window, { code: 'KeyS', metaKey: true });
    await waitFor(() => expect(io.text('/v/Beta.md')).toBe('Now'), { timeout: 500 });
  });

  it('saves a ticked task to the file', async () => {
    const io = open();
    fireEvent.click(await noteRow('Alpha'));
    fireEvent.click(await screen.findByRole('checkbox'));
    await waitFor(() => expect(io.text('/v/Alpha.md')).toContain('- [x] do it'));
  });

  it('follows a link to another note', async () => {
    open();
    fireEvent.click(await noteRow('Alpha'));
    const link = await screen.findByRole('link', { name: 'Beta' });
    fireEvent.click(link);
    expect(await screen.findByText('Beta body')).toBeInTheDocument();
  });

  it('previews a note when the pointer rests on a link to it', async () => {
    open();
    fireEvent.click(await noteRow('Alpha'));
    fireEvent.mouseEnter(await screen.findByRole('link', { name: 'Beta' }));
    const preview = await screen.findByRole('dialog', { name: 'Preview of Beta' });
    expect(preview).toHaveTextContent('Beta body');
    expect(preview.closest('[data-vault-shell]')).not.toBeNull();
  });

  it('jumps to a note from the quick switcher', async () => {
    open();
    await noteRow('Alpha');
    fireEvent.keyDown(window, { code: 'KeyO', metaKey: true });
    const input = await screen.findByLabelText('Note name');
    fireEvent.change(input, { target: { value: 'bet' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByText('Beta body')).toBeInTheDocument();
    expect(screen.queryByLabelText('Note name')).not.toBeInTheDocument();
  });

  it('shows who links to a note in the links panel', async () => {
    open();
    fireEvent.click(await noteRow('Beta'));
    await screen.findByText('Beta body');
    const panel = await screen.findByRole('complementary', { name: 'Links and outline' });
    await waitFor(() => expect(within(panel).getByText('Alpha')).toBeInTheDocument());
  });

  it('says the graph is showing in the links panel, rather than the last note’s links', async () => {
    open();
    fireEvent.click(await noteRow('Beta'));
    await screen.findByText('Beta body');
    const panel = await screen.findByRole('complementary', { name: 'Links and outline' });
    await waitFor(() => expect(within(panel).getByText('Alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Graph' }));
    expect(await within(panel).findByText(/Showing the graph/)).toBeInTheDocument();
    expect(within(panel).queryByText('Alpha')).toBeNull();
  });

  it('runs a search when a tag is clicked', async () => {
    open();
    fireEvent.click(await noteRow('Alpha'));
    fireEvent.click(await screen.findByRole('button', { name: /topic/ }));
    expect(await screen.findByRole('searchbox')).toHaveValue('tag:topic');
  });

  it('says so when the vault isn’t there, and opens it once it is', async () => {
    const io = open({ '/elsewhere/x.md': '' });
    expect(await screen.findByRole('alert')).toHaveTextContent('isn’t here yet');
    expect(screen.queryByRole('tree')).not.toBeInTheDocument();
    io.put('/v/Alpha.md', '# Hello');
    const stat = vi.spyOn(fs, 'stat').mockResolvedValue({} as FileEntry);
    fireEvent.click(screen.getByRole('button', { name: 'Create v' }));
    expect(await noteRow('Alpha')).toBeInTheDocument();
    stat.mockRestore();
  });

  it('never says a vault has no notes before it’s finished looking', async () => {
    const io = new FakeIo(TREE);
    let letGo: () => void = () => undefined;
    io.gate = new Promise<void>((resolve) => {
      letGo = resolve;
    });
    const handle = {
      id: 'w',
      focused: true,
      setTitle,
      startDrag: vi.fn(),
      toggleMaximize: vi.fn(),
      setCloseGuard: () => () => undefined,
    } as unknown as WindowHandle;
    render(
      <WindowContext.Provider value={handle}>
        <Harness io={io} />
      </WindowContext.Provider>,
    );
    expect(screen.queryByText(/no notes yet/)).not.toBeInTheDocument();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText(/no notes yet/)).not.toBeInTheDocument();
    letGo();
    expect(await noteRow('Alpha')).toBeInTheDocument();
  });

  it('puts the tabs back the next time', async () => {
    localStorage.setItem(
      `vault:${ROOT}:tabs`,
      JSON.stringify({
        tabs: [
          { rel: 'Beta.md', kind: 'note' },
          { rel: 'Gone.md', kind: 'note' },
        ],
        at: 0,
      }),
    );
    open();
    expect(await screen.findByText('Beta body')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Gone/ })).not.toBeInTheDocument();
  });

  it('runs anything from the command palette on Option+P, keeping the latest on top', async () => {
    open();
    await noteRow('Alpha');
    const press = () => fireEvent.keyDown(window, { code: 'KeyP', altKey: true });

    press();
    fireEvent.change(screen.getByLabelText('Command name'), { target: { value: 'graph' } });
    const row = screen.getByRole('option', { name: /View: Graph/ });
    expect(row).toHaveTextContent('⌥⇧G');
    fireEvent.click(row);

    expect(screen.queryByRole('dialog', { name: 'Commands' })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('tablist', { name: 'Open notes' })).getByRole('tab', {
        name: /Graph/,
      }),
    ).toHaveAttribute('aria-selected', 'true');

    press();
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('View: Graph');
    // Pressing it again puts it away, and nothing lists the palette as a command of its own.
    expect(screen.queryByRole('option', { name: /Command Palette/ })).not.toBeInTheDocument();
    press();
    expect(screen.queryByRole('dialog', { name: 'Commands' })).not.toBeInTheDocument();
  });

  it('offers Rename from the palette while reading, and leaves Bold for editing', async () => {
    open();
    fireEvent.click(await noteRow('Alpha'));
    await screen.findByRole('textbox', { name: 'Note title' });
    fireEvent.keyDown(window, { code: 'KeyP', altKey: true });
    const names = screen.getAllByRole('option').map((row) => row.textContent);
    expect(names).toContain('Note: Rename…');
    expect(names).toContain('Edit: Find in Note⌘F');
    expect(names.some((name) => name.startsWith('Edit: Bold'))).toBe(false);

    fireEvent.click(screen.getByRole('option', { name: 'Note: Rename…' }));
    const title = await screen.findByRole('textbox', { name: 'Note title' });
    await waitFor(() => expect(document.activeElement).toBe(title));
  });

  it('opens the vault switcher from the bottom corner, and remembers this vault', async () => {
    localStorage.clear();
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Open another vault' }));
    expect(await screen.findByRole('dialog', { name: 'Open another vault' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Choose Folder…' })).toBeInTheDocument();
    expect(localStorage.getItem('vault:recent-vaults')).toContain(ROOT);
  });

  describe('the keyboard', () => {
    const editNote = async () => {
      fireEvent.click(await noteRow('Alpha'));
      await screen.findByRole('heading', { name: 'Alpha heading' });
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      const editor = await noteBox();
      expect(document.activeElement).toBe(editor);
      return editor;
    };

    // As in the real app, where it rehearses each unmount.
    it('goes into a palette from the note being edited, and comes back', async () => {
      open();
      const editor = await editNote();
      fireEvent.keyDown(window, { code: 'KeyP', altKey: true });
      const field = screen.getByLabelText('Command name');
      expect(document.activeElement).toBe(field);
      fireEvent.keyDown(field, { key: 'Escape' });
      expect(document.activeElement).toBe(editor);
    });

    it('goes into the search box from the Search icon', async () => {
      open();
      await noteRow('Alpha');
      fireEvent.click(screen.getByRole('tab', { name: 'Search' }));
      expect(document.activeElement).toBe(await screen.findByRole('searchbox'));
    });

    it('stays put when the sidebar comes back showing search', async () => {
      open();
      const editor = await editNote();
      fireEvent.click(screen.getByRole('tab', { name: 'Search' }));
      fireEvent.click(screen.getByRole('button', { name: 'Hide the sidebar' }));
      act(() => editor.focus());
      fireEvent.click(screen.getByRole('button', { name: 'Show the sidebar' }));
      act(() => editor.focus());
      expect(document.activeElement).toBe(editor);
      expect(screen.getByRole('searchbox')).not.toHaveFocus();
    });

    it('moves off the button to the page in a new tab', async () => {
      open();
      await noteRow('Alpha');
      const button = screen.getByRole('button', { name: 'New tab' });
      button.focus();
      fireEvent.click(button);
      expect(button).not.toHaveFocus();
      expect(document.activeElement).toHaveAttribute('data-pane-focus');
    });

    it('comes back to the exact pixel from a look at the editor', async () => {
      open();
      fireEvent.click(await noteRow('Alpha'));
      await screen.findByRole('heading', { name: 'Alpha heading' });
      const reader = () => {
        const element = document.querySelector<HTMLElement>('[data-note-scroller]');
        if (!element) throw new Error('No reader');
        return element;
      };
      reader().scrollTop = 1234;
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      await noteBox();
      fireEvent.click(screen.getByRole('button', { name: 'Read' }));
      await screen.findByRole('heading', { name: 'Alpha heading' });
      expect(reader().scrollTop).toBe(1234);
    });

    it('is ready to scroll a note being read', async () => {
      open();
      fireEvent.click(await noteRow('Alpha'));
      await screen.findByRole('heading', { name: 'Alpha heading' });
      expect(document.activeElement).toHaveAttribute('data-note-scroller');
    });
  });

  it('shows one palette at a time', async () => {
    open();
    await noteRow('Alpha');
    fireEvent.keyDown(window, { code: 'KeyO', metaKey: true });
    expect(screen.getByLabelText('Note name')).toBeInTheDocument();
    fireEvent.keyDown(window, { code: 'KeyP', altKey: true });
    expect(screen.getByLabelText('Command name')).toBeInTheDocument();
    expect(screen.queryByLabelText('Note name')).not.toBeInTheDocument();
  });

  describe('Insert Template', () => {
    const WITH_TEMPLATE = {
      ...TREE,
      '/v/Templates/Meeting.md': '---\nkind: log\n---\nAbout {{title}}\n',
    };

    async function insertInto(mode: 'read' | 'edit') {
      const io = open(WITH_TEMPLATE);
      fireEvent.click(await noteRow('Beta'));
      await screen.findByText('Beta body');
      if (mode === 'edit') {
        fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
        await noteBox();
      }
      fireEvent.keyDown(window, { code: 'KeyP', altKey: true });
      const box = screen.getByLabelText('Command name');
      fireEvent.change(box, { target: { value: 'insert template' } });
      fireEvent.keyDown(box, { key: 'Enter' });
      const picker = await screen.findByLabelText('Template name');
      await screen.findByRole('option', { name: 'Meeting' });
      fireEvent.keyDown(picker, { key: 'Enter' });
      return io;
    }

    it('puts one into a note being edited, its properties at the top', async () => {
      const io = await insertInto('edit');
      await waitFor(() => expect(io.text('/v/Beta.md')).toContain('About Beta'), { timeout: 4000 });
      expect(io.text('/v/Beta.md')).toMatch(/^---\nkind: log\n---\n/);
      expect(screen.queryByLabelText('Template name')).toBeNull();
    });

    it('adds it to the end of a note being read', async () => {
      const io = await insertInto('read');
      await waitFor(() => expect(io.text('/v/Beta.md')).toContain('About Beta'), { timeout: 4000 });
      expect(io.text('/v/Beta.md')).toBe('---\nkind: log\n---\nBeta body\nAbout Beta\n');
    });
  });

  describe('in a narrow window', () => {
    function narrow(width: number) {
      const watching: { element: Element; callback: ResizeObserverCallback }[] = [];
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(private readonly callback: ResizeObserverCallback) {}
          observe(element: Element) {
            watching.push({ element, callback: this.callback });
          }
          disconnect() {
            return undefined;
          }
        },
      );
      return async () => {
        await screen.findByRole('button', { name: 'Graph' });
        const shell = watching.find(({ element }) => element.hasAttribute('data-vault-shell'));
        act(() =>
          shell?.callback(
            [{ contentRect: { width } } as ResizeObserverEntry],
            {} as ResizeObserver,
          ),
        );
      };
    }

    it('keeps the sidebar out of the way until asked, then floats it over the note', async () => {
      const resize = narrow(500);
      open();
      await resize();
      expect(screen.queryByRole('complementary', { name: /Files, search/ })).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Show the sidebar' }));
      fireEvent.click(await noteRow('Alpha'));
      await screen.findByRole('heading', { name: 'Alpha heading' });
      // Choosing a note is what it was asked for, so it goes.
      expect(screen.queryByRole('complementary', { name: /Files, search/ })).toBeNull();
    });

    it('lets one panel float at a time, shut by Escape', async () => {
      const resize = narrow(500);
      open();
      await resize();
      fireEvent.click(screen.getByRole('button', { name: 'Show the sidebar' }));
      expect(screen.getByRole('complementary', { name: /Files, search/ })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Show the links panel' }));
      expect(screen.queryByRole('complementary', { name: /Files, search/ })).toBeNull();
      expect(screen.getByRole('complementary', { name: /Links and outline/ })).toBeInTheDocument();

      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() =>
        expect(screen.queryByRole('complementary', { name: /Links and outline/ })).toBeNull(),
      );
    });

    it('keeps the sidebar beside the note, and floats only the links panel, at a middling width', async () => {
      const resize = narrow(760);
      open();
      await resize();
      expect(screen.getByRole('complementary', { name: /Files, search/ })).toBeInTheDocument();
      expect(screen.queryByRole('complementary', { name: /Links and outline/ })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Show the links panel' }));
      expect(screen.getByRole('complementary', { name: /Links and outline/ })).toBeInTheDocument();
      expect(screen.queryByRole('separator', { name: 'Resize the links panel' })).toBeNull();
    });

    it('remembers the wide window’s choice while panels are borrowed', async () => {
      const resize = narrow(500);
      open();
      await resize();
      const saved = () => JSON.stringify(Object.entries(localStorage));
      const before = saved();
      fireEvent.click(screen.getByRole('button', { name: 'Show the sidebar' }));
      fireEvent.click(screen.getByRole('button', { name: 'Hide the sidebar' }));
      expect(saved()).toBe(before);
    });
  });
});
