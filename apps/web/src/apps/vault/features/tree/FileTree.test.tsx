import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PreviewContext } from '../../shared/preview';
import type { IndexSnapshot, VaultFile, VaultNavigator } from '../../shared/types';

import { useContextMenu } from '@/shell/menu/context-menu';
import type { MenuAction } from '@/shell/menu/types';

import { FileTree, type TreeActions } from './FileTree';
import { ancestors, buildTree, canDropInto, type TreeSort } from './model';

function file(rel: string): VaultFile {
  return {
    rel,
    name: rel.slice(rel.lastIndexOf('/') + 1),
    id: 1,
    size: 0,
    mtime: 0,
    isNote: rel.endsWith('.md'),
  };
}

function snapshotOf(rels: string[], folders: string[], status: IndexSnapshot['status'] = 'ready') {
  return {
    root: '/v',
    status,
    error: null,
    isVault: true,
    listed: true,
    folders: new Set(['', ...folders]),
    files: new Map(rels.map((rel) => [rel, file(rel)])),
    facts: new Map(),
    progress: { read: 0, total: 0, failed: 0 },
    filesVersion: 1,
    notesVersion: 1,
  } satisfies IndexSnapshot;
}

const open = vi.fn();
const nav: VaultNavigator = { open, follow: vi.fn(), search: vi.fn() };

function actions(): TreeActions {
  return {
    newNote: vi.fn(() => Promise.resolve()),
    newFolder: vi.fn(() => Promise.resolve()),
    rename: vi.fn(() => Promise.resolve<string | null>(null)),
    move: vi.fn(() => Promise.resolve()),
    trash: vi.fn(() => Promise.resolve()),
    duplicate: vi.fn(() => Promise.resolve()),
    reveal: vi.fn(),
  };
}

function Harness({
  snapshot,
  activeRel = null,
  act = actions(),
}: {
  snapshot: IndexSnapshot;
  activeRel?: string | null;
  act?: TreeActions;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  return (
    <FileTree
      snapshot={snapshot}
      activeRel={activeRel}
      nav={nav}
      actions={act}
      expanded={expanded}
      onExpandedChange={setExpanded}
    />
  );
}

const scrollIntoView = vi.fn();
Element.prototype.scrollIntoView = scrollIntoView;

afterEach(cleanup);

describe('buildTree', () => {
  it('sorts folders and files like a person would', () => {
    const tree = buildTree(
      new Set(['', 'b', 'a']),
      new Map(['note 10.md', 'note 2.md', 'a/x.md'].map((rel) => [rel, file(rel)])),
    );
    expect(tree.get('')?.folders.map((folder) => folder.name)).toEqual(['a', 'b']);
    expect(tree.get('')?.files.map((entry) => entry.name)).toEqual(['note 2.md', 'note 10.md']);
    expect(tree.get('a')?.files.map((entry) => entry.rel)).toEqual(['a/x.md']);
  });

  it('finds the folders above a path', () => {
    expect(ancestors('a/b/c.md')).toEqual(['a', 'a/b']);
    expect(ancestors('c.md')).toEqual([]);
  });
});

describe('FileTree', () => {
  const snapshot = snapshotOf(['Home.md', 'Dir/Inner.md', 'pic.png'], ['Dir']);

  it('shows a loading state instead of an empty tree while crawling', () => {
    render(<Harness snapshot={snapshotOf([], [], 'crawling')} />);
    expect(screen.getByText('Reading folders…')).toBeInTheDocument();
    expect(screen.queryByText(/no notes/)).not.toBeInTheDocument();
  });

  it('says so only when the vault really is empty', () => {
    render(<Harness snapshot={snapshotOf([], [])} />);
    expect(screen.getByText(/no notes/)).toBeInTheDocument();
  });

  it('draws folders collapsed, with notes under their names', () => {
    render(<Harness snapshot={snapshot} />);
    expect(screen.getByRole('treeitem', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('treeitem', { name: 'pic.png' })).toBeInTheDocument();
    expect(screen.queryByRole('treeitem', { name: 'Inner' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('treeitem', { name: 'Dir' }));
    expect(screen.getByRole('treeitem', { name: 'Inner' })).toBeInTheDocument();
  });

  it('opens a note on click, in a new tab with the modifier held', () => {
    render(<Harness snapshot={snapshot} />);
    fireEvent.click(screen.getByRole('treeitem', { name: 'Home' }));
    expect(open).toHaveBeenLastCalledWith('Home.md', { newTab: false });
    fireEvent.click(screen.getByRole('treeitem', { name: 'Home' }), { metaKey: true });
    expect(open).toHaveBeenLastCalledWith('Home.md', { newTab: true });
  });

  it('opens the tree down to the current note', () => {
    render(<Harness snapshot={snapshot} activeRel="Dir/Inner.md" />);
    expect(screen.getByRole('treeitem', { name: 'Inner' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('scrolls to a row it is asked to show, then says it has', () => {
    const onRevealed = vi.fn();
    scrollIntoView.mockClear();
    render(
      <FileTree
        snapshot={snapshot}
        activeRel={null}
        nav={nav}
        actions={actions()}
        expanded={new Set(['Dir'])}
        onExpandedChange={vi.fn()}
        reveal="Dir"
        onRevealed={onRevealed}
      />,
    );
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(onRevealed).toHaveBeenCalledTimes(1);
  });

  describe('keeping the current note in view', () => {
    const tree = snapshotOf(['Dir/Inner.md', 'Other/Far.md', 'Home.md'], ['Dir', 'Other']);
    const scrolled = () => scrollIntoView.mock.calls.length;

    beforeEach(() => {
      scrollIntoView.mockClear();
    });

    it('scrolls to it when it becomes current, once its folders are open', () => {
      render(<Harness snapshot={tree} activeRel="Dir/Inner.md" />);
      expect(screen.getByRole('treeitem', { name: 'Inner' })).toBeInTheDocument();
      expect(scrolled()).toBe(1);
    });

    it('leaves the tree alone when a folder is opened or closed', () => {
      render(<Harness snapshot={tree} activeRel="Dir/Inner.md" />);
      const before = scrolled();
      fireEvent.click(screen.getByRole('treeitem', { name: 'Other' }));
      expect(screen.getByRole('treeitem', { name: 'Far' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('treeitem', { name: 'Other' }));
      expect(scrolled()).toBe(before);
    });

    it('scrolls again when another note becomes current', () => {
      const { rerender } = render(<Harness snapshot={tree} activeRel="Dir/Inner.md" />);
      const before = scrolled();
      rerender(<Harness snapshot={tree} activeRel="Other/Far.md" />);
      expect(scrolled()).toBe(before + 1);
    });
  });
});

describe('FileTree rows', () => {
  const row = (name: string) => screen.getByRole('treeitem', { name });
  const menuOn = (element: Element) => {
    fireEvent.contextMenu(element);
    return useContextMenu.getState().menu?.entries as MenuAction[];
  };
  const labels = (entries: MenuAction[]) =>
    entries.filter((entry) => 'label' in entry).map((entry) => entry.label);

  it('says the whole path in a tooltip only when the name is cut short', () => {
    render(<Harness snapshot={snapshotOf(['short.md', 'long.md'], [])} />);
    const name = (rel: string) => row(rel).querySelector('[data-name]')!;
    Object.defineProperties(name('long'), {
      scrollWidth: { value: 300 },
      clientWidth: { value: 100 },
    });
    fireEvent.pointerEnter(row('short'));
    fireEvent.pointerEnter(row('long'));
    expect(row('short')).not.toHaveAttribute('title', 'short.md');
    expect(row('long')).toHaveAttribute('title', 'long.md');
  });

  it('labels an attachment with its kind and a note with nothing', () => {
    render(<Harness snapshot={snapshotOf(['a.md', 'b.png'], [])} />);
    expect(row('a').textContent).toBe('a');
    expect(row('b.png').querySelector('[data-name]')).toHaveTextContent('b');
  });

  it('starts renaming on F2', () => {
    render(<Harness snapshot={snapshotOf(['a.md'], [])} />);
    fireEvent.keyDown(row('a'), { key: 'F2' });
    expect(screen.getByRole('textbox', { name: 'New name' })).toHaveValue('a');
  });

  it('puts a refused name back in the field, saying why', async () => {
    const rename = vi.fn(() => Promise.resolve<string | null>('“b” already exists here.'));
    render(<Harness snapshot={snapshotOf(['a.md'], [])} act={{ ...actions(), rename }} />);
    fireEvent.keyDown(row('a'), { key: 'F2' });
    const field = screen.getByRole('textbox', { name: 'New name' });
    fireEvent.change(field, { target: { value: 'b' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(await screen.findByRole('alert')).toHaveTextContent('already exists');
    expect(screen.getByRole('textbox', { name: 'New name' })).toHaveValue('b');
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'New name' }), { key: 'Escape' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(row('a')).toBeInTheDocument();
  });

  it('offers what suits a note', () => {
    const duplicate = vi.fn(() => Promise.resolve());
    render(<Harness snapshot={snapshotOf(['a.md'], [])} act={{ ...actions(), duplicate }} />);
    const entries = menuOn(row('a'));
    expect(labels(entries)).toEqual([
      'Open in New Tab',
      'Rename…',
      'Make a Copy',
      'Copy Path',
      'Show in Files',
      'Move to Trash',
    ]);
    entries.find((entry) => entry.label === 'Open in New Tab')?.onSelect?.();
    expect(open).toHaveBeenCalledWith('a.md', { newTab: true });
    entries.find((entry) => entry.label === 'Make a Copy')?.onSelect?.();
    expect(duplicate).toHaveBeenCalledWith('a.md');
  });

  it('offers what suits a folder, and the empty space', () => {
    const newNote = vi.fn(() => Promise.resolve());
    render(<Harness snapshot={snapshotOf([], ['f'])} act={{ ...actions(), newNote }} />);
    const entries = menuOn(row('f'));
    expect(labels(entries)).toEqual([
      'New Note',
      'New Folder',
      'Rename…',
      'Copy Path',
      'Show in Files',
      'Move to Trash',
    ]);
    entries.find((entry) => entry.label === 'New Note')?.onSelect?.();
    expect(newNote).toHaveBeenCalledWith('f');
    expect(labels(menuOn(screen.getByRole('tree')))).toEqual([
      'New Note',
      'New Folder',
      'Show in Files',
    ]);
  });
});

describe('buildTree sorting', () => {
  const files = new Map(
    [
      { ...file('b.md'), mtime: 1 },
      { ...file('a.md'), mtime: 3 },
      { ...file('c.md'), mtime: 2 },
    ].map((entry) => [entry.rel, entry]),
  );
  const order = (sort: TreeSort) =>
    buildTree(new Set(['']), files, sort)
      .get('')
      ?.files.map((entry) => entry.name);

  it('sorts files by name or by when they changed, either way round', () => {
    expect(order('name-asc')).toEqual(['a.md', 'b.md', 'c.md']);
    expect(order('name-desc')).toEqual(['c.md', 'b.md', 'a.md']);
    expect(order('modified-desc')).toEqual(['a.md', 'c.md', 'b.md']);
    expect(order('modified-asc')).toEqual(['b.md', 'c.md', 'a.md']);
  });

  it('keeps folders in name order when files go by time', () => {
    const tree = buildTree(new Set(['', 'x', 'y']), files, 'modified-asc');
    expect(tree.get('')?.folders.map((folder) => folder.name)).toEqual(['x', 'y']);
  });
});

describe('folding a folder', () => {
  /** jsdom has no AnimationEvent, and React then listens for the prefixed name. */
  const endOfAnimation = () => new Event('webkitAnimationEnd', { bubbles: true });

  function showFolder(expanded: ReadonlySet<string>) {
    return (
      <FileTree
        snapshot={snapshotOf(['A/One.md'], ['A'])}
        activeRel={null}
        nav={nav}
        actions={actions()}
        expanded={expanded}
        onExpandedChange={vi.fn()}
      />
    );
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shuts at once when motion’s unwanted', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { rerender } = render(showFolder(new Set(['A'])));
    expect(screen.getByRole('treeitem', { name: 'One' })).toBeInTheDocument();
    rerender(showFolder(new Set()));
    expect(screen.queryByRole('treeitem', { name: 'One' })).toBeNull();
  });

  it('keeps the rows there, out of reach, until the fold has run', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { rerender } = render(showFolder(new Set(['A'])));
    const group = screen.getByRole('group');
    // Open from the start, so nothing slides as the tree first appears.
    expect(group.className).not.toContain('opening');

    rerender(showFolder(new Set()));
    expect(group).toHaveAttribute('inert');
    expect(group.className).toContain('closing');
    fireEvent(group, endOfAnimation());
    expect(screen.queryByRole('group')).toBeNull();

    rerender(showFolder(new Set(['A'])));
    const again = screen.getByRole('group');
    expect(again.className).toContain('opening');
    fireEvent(again, endOfAnimation());
    expect(again.className).not.toContain('opening');
  });
});

describe('FileTree previews', () => {
  function showTree() {
    const show = vi.fn();
    render(
      <PreviewContext.Provider value={{ show, leave: vi.fn(), cancel: vi.fn() }}>
        <FileTree
          snapshot={snapshotOf(['One.md', 'pic.png'], [])}
          activeRel={null}
          nav={nav}
          actions={actions()}
          expanded={new Set()}
          onExpandedChange={vi.fn()}
        />
      </PreviewContext.Provider>,
    );
    return show;
  }

  it('previews a note only with Cmd or Ctrl held, and never a picture', () => {
    const show = showTree();
    const row = screen.getByRole('treeitem', { name: 'One' });
    fireEvent.mouseEnter(row);
    expect(show).not.toHaveBeenCalled();
    fireEvent.mouseLeave(row);
    fireEvent.mouseEnter(row, { metaKey: true });
    expect(show).toHaveBeenCalledWith(row, 'One.md', expect.objectContaining({ side: 'beside' }));
    show.mockClear();
    fireEvent.mouseEnter(screen.getByRole('treeitem', { name: 'pic.png' }), { ctrlKey: true });
    expect(show).not.toHaveBeenCalled();
  });

  it('previews the row under a still pointer when the key goes down, until it has left', () => {
    const show = showTree();
    const row = screen.getByRole('treeitem', { name: 'One' });
    fireEvent.mouseEnter(row);
    fireEvent.keyDown(window, { key: 'a' });
    expect(show).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Meta' });
    expect(show).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: 'Meta' });
    expect(show).toHaveBeenCalledTimes(1);

    show.mockClear();
    fireEvent.mouseLeave(row);
    fireEvent.mouseEnter(row);
    fireEvent.mouseLeave(row);
    fireEvent.keyDown(window, { key: 'Meta' });
    expect(show).not.toHaveBeenCalled();
  });
});

describe('dragging between folders', () => {
  const FILES = ['A/One.md', 'B/Two.md', 'Top.md', 'pic.png'];
  const FOLDERS = ['A', 'A/Sub', 'B'];

  /** jsdom's drag events carry no dataTransfer, so one is given to them. */
  function drag(kind: 'dragStart' | 'dragOver' | 'drop' | 'dragEnd', on: Element) {
    const data = new Map<string, string>();
    const event = createEvent[kind](on);
    Object.defineProperty(event, 'dataTransfer', {
      value: {
        setData: (type: string, value: string) => data.set(type, value),
        effectAllowed: '',
        dropEffect: '',
      },
    });
    fireEvent(on, event);
    return { event, data };
  }

  const row = (name: string | RegExp) => screen.getByRole('treeitem', { name });

  function setup() {
    const move = vi.fn(() => Promise.resolve());
    render(<Harness snapshot={snapshotOf(FILES, FOLDERS)} act={{ ...actions(), move }} />);
    return move;
  }

  it('moves a note into the folder it is dropped on', () => {
    const move = setup();
    drag('dragStart', row('Top'));
    const over = drag('dragOver', row('B'));
    expect(over.event.defaultPrevented).toBe(true);
    expect(row('B').parentElement?.className).toMatch(/dropInto/);
    drag('drop', row('B'));
    expect(move).toHaveBeenCalledWith('Top.md', 'B', false);
    expect(row('B').parentElement?.className).not.toMatch(/dropInto/);
  });

  it('counts a drop on a file as its folder, and on empty space as the root', async () => {
    const move = setup();
    fireEvent.click(row('B'));
    fireEvent.click(row('A'));
    drag('dragStart', row('Two'));
    drag('dragOver', row('One'));
    drag('drop', row('One'));
    expect(move).toHaveBeenCalledWith('B/Two.md', 'A', false);

    await waitFor(() => expect(row('Two').querySelector('[role="status"]')).toBeNull());
    drag('dragStart', row('Two'));
    const tree = screen.getByRole('tree');
    drag('dragOver', tree);
    expect(tree.className).toMatch(/dropRoot/);
    drag('drop', tree);
    expect(move).toHaveBeenCalledWith('B/Two.md', '', false);
  });

  it('moves a folder, saying it is one', () => {
    const move = setup();
    drag('dragStart', row('A'));
    drag('dragOver', row('B'));
    drag('drop', row('B'));
    expect(move).toHaveBeenCalledWith('A', 'B', true);
  });

  it('won’t drop something where it already is, or a folder inside itself', () => {
    const move = setup();
    fireEvent.click(row('A'));
    drag('dragStart', row('A'));
    expect(drag('dragOver', row('Sub')).event.defaultPrevented).toBe(false);
    expect(drag('dragOver', row('A')).event.defaultPrevented).toBe(false);
    drag('drop', row('Sub'));
    drag('dragEnd', row('A'));
    drag('dragStart', row('Top'));
    expect(drag('dragOver', screen.getByRole('tree')).event.defaultPrevented).toBe(false);
    drag('drop', screen.getByRole('tree'));
    expect(move).not.toHaveBeenCalled();
  });

  it('ignores things dragged in from elsewhere', () => {
    const move = setup();
    expect(drag('dragOver', row('B')).event.defaultPrevented).toBe(false);
    drag('drop', row('B'));
    expect(move).not.toHaveBeenCalled();
  });

  it('forgets the drag when it is called off', () => {
    setup();
    drag('dragStart', row('Top'));
    drag('dragOver', row('B'));
    drag('dragEnd', row('Top'));
    expect(row('B').parentElement?.className).not.toMatch(/dropInto/);
    expect(drag('dragOver', row('B')).event.defaultPrevented).toBe(false);
  });

  it('opens a closed folder when something rests over it', () => {
    vi.useFakeTimers();
    try {
      setup();
      drag('dragStart', row('Top'));
      drag('dragOver', row('A'));
      act(() => {
        vi.advanceTimersByTime(599);
      });
      expect(row('A')).toHaveAttribute('aria-expanded', 'false');
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(row('A')).toHaveAttribute('aria-expanded', 'true');
    } finally {
      vi.useRealTimers();
    }
  });

  it('carries a link for dropping into a note being edited', () => {
    setup();
    expect(drag('dragStart', row('Top')).data.get('text/plain')).toBe('[[Top]]');
    drag('dragEnd', row('Top'));
    expect(drag('dragStart', row(/pic/)).data.get('text/plain')).toBe('![[pic.png]]');
  });
});

describe('canDropInto', () => {
  it('allows another folder and the root, but not home or inside itself', () => {
    expect(canDropInto('A/One.md', 'B')).toBe(true);
    expect(canDropInto('A/One.md', '')).toBe(true);
    expect(canDropInto('A/One.md', 'A')).toBe(false);
    expect(canDropInto('Top.md', '')).toBe(false);
    expect(canDropInto('A', 'A')).toBe(false);
    expect(canDropInto('A', 'A/Sub')).toBe(false);
    expect(canDropInto('A', 'AB')).toBe(true);
  });
});
