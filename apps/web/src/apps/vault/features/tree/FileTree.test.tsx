import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { IndexSnapshot, VaultFile, VaultNavigator } from '../../shared/types';

import { FileTree, type TreeActions } from './FileTree';
import { ancestors, buildTree } from './model';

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
    rename: vi.fn(() => Promise.resolve()),
    trash: vi.fn(() => Promise.resolve()),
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
