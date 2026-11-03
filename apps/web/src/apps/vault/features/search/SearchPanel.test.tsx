import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';

import { NO_FACTS } from '../../shared/markdown/facts';
import { PreviewContext } from '../../shared/preview';
import type { IndexSnapshot, VaultFile } from '../../shared/types';

import { SearchPanel } from './SearchPanel';
import type { SearchSort } from './sort';

afterEach(cleanup);

const show = vi.fn();

const TEXTS: Record<string, string> = {
  'One.md': 'first line\nthe needle here',
  'Two.md': 'nothing at all',
};

const file = (rel: string): VaultFile => ({
  rel,
  name: rel,
  id: 1,
  size: 1,
  mtime: 0,
  isNote: true,
});

function snapshot(patch: Partial<IndexSnapshot> = {}): IndexSnapshot {
  return {
    root: '/v',
    status: 'ready',
    error: null,
    isVault: true,
    listed: true,
    folders: new Set(['']),
    files: new Map(Object.keys(TEXTS).map((rel) => [rel, file(rel)])),
    facts: new Map([['Two.md', { ...NO_FACTS, tags: ['work'] }]]),
    progress: { read: 2, total: 2, failed: 0 },
    filesVersion: 1,
    notesVersion: 1,
    ...patch,
  };
}

function setup(
  query: string,
  patch?: Partial<IndexSnapshot>,
  sort: SearchSort = 'name-asc',
  onSort: (sort: SearchSort) => void = vi.fn(),
) {
  const open = vi.fn(() => Promise.resolve());
  const onQueryChange = vi.fn();
  const panel = (typed: string) => (
    <PreviewContext.Provider value={{ show, leave: vi.fn(), cancel: vi.fn() }}>
      <SearchPanel
        snapshot={snapshot(patch)}
        index={{ textOf: (rel) => TEXTS[rel] ?? null }}
        nav={{ open, follow: vi.fn(), search: vi.fn() }}
        query={typed}
        onQueryChange={onQueryChange}
        focusSignal={0}
        onFocusTaken={() => undefined}
        sort={sort}
        onSort={onSort}
      />
    </PreviewContext.Provider>
  );
  const { rerender } = render(panel(query));
  return { open, onQueryChange, type: (typed: string) => rerender(panel(typed)) };
}

describe('SearchPanel', () => {
  it('explains itself before there is a query', () => {
    setup('');
    expect(screen.getByText(/Words must all appear/)).toBeInTheDocument();
  });

  it('lists matches and goes to the line when a snippet is clicked', async () => {
    const { open } = setup('needle');
    const line = await screen.findByRole('button', { name: 'the needle here' });
    expect(screen.getByRole('status')).toHaveTextContent('1 note');
    fireEvent.click(line);
    expect(open).toHaveBeenCalledWith('One.md', { line: 1, find: 'needle', newTab: false });
  });

  it('says it’s searching from the first moment, not only after the pause for typing', () => {
    const { type } = setup('');
    type('needle');
    expect(screen.queryByText(/Words must all appear/)).toBeNull();
    expect(screen.getByText('Searching…')).toBeInTheDocument();
  });

  it('keeps a query on one line however it’s typed, and clears it on Esc', () => {
    const { onQueryChange } = setup('needle');
    const field = screen.getByRole('searchbox');
    fireEvent.change(field, { target: { value: 'one\ntwo' } });
    expect(onQueryChange).toHaveBeenLastCalledWith('one two');
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(onQueryChange).toHaveBeenLastCalledWith('');
  });

  it('runs tag searches from the index’s facts', async () => {
    setup('tag:work');
    expect(await screen.findByRole('button', { name: 'Two' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'One' })).toBeNull();
  });

  it('says how much has been read while the index is working, not “no results”', async () => {
    setup('zzz', { status: 'crawling', progress: { read: 1, total: 9, failed: 0 } });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('0 notes'));
    expect(screen.getByRole('status')).toHaveTextContent('Read 1 of 9 so far');
  });

  it('says when some notes could not be searched', async () => {
    setup('needle', { progress: { read: 2, total: 3, failed: 1 } });
    expect(await screen.findByText(/1 note couldn’t be read/)).toBeInTheDocument();
  });

  it('folds a note’s matches away, one at a time or all at once', async () => {
    setup('needle');
    const line = await screen.findByRole('button', { name: 'the needle here' });
    fireEvent.click(screen.getByRole('button', { name: 'Hide matches in One' }));
    expect(line).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show matches in One' }));
    expect(screen.getByRole('button', { name: 'the needle here' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse results' }));
    expect(screen.queryByRole('button', { name: 'the needle here' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand results' }));
    expect(screen.getByRole('button', { name: 'the needle here' })).toBeInTheDocument();
  });

  it('lights up words found in a note’s name, and says which folder it’s in', async () => {
    setup('plan', {
      files: new Map([['Work/Big Plan.md', file('Work/Big Plan.md')]]),
    });
    const row = await screen.findByRole('button', { name: /Big Plan/ });
    expect(row.querySelector('mark')).toHaveTextContent('Plan');
    expect(row).toHaveTextContent('Work');
  });

  it('puts results in the order asked for', async () => {
    const files = new Map([
      ['Aa.md', { ...file('Aa.md'), mtime: 1 }],
      ['Bb.md', { ...file('Bb.md'), mtime: 2 }],
    ]);
    const onSort = vi.fn();
    setup('-file:zz', { files }, 'modified-desc', onSort);
    await screen.findByRole('button', { name: 'Bb' });
    const names = screen
      .getAllByRole('button', { name: /^(Aa|Bb)$/ })
      .map((row) => row.textContent);
    expect(names).toEqual(['Bb', 'Aa']);
    fireEvent.click(screen.getByRole('button', { name: 'Sort order' }));
    const byName = useContextMenu
      .getState()
      .menu?.entries.find((entry) => 'label' in entry && entry.label === 'File Name (A to Z)');
    act(() => {
      if (byName && 'onSelect' in byName) byName.onSelect?.();
    });
    expect(onSort).toHaveBeenCalledWith('name-asc');
  });

  it('says plainly when nothing matches', async () => {
    setup('zzz');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('No notes match'));
  });

  it('previews a note when the pointer rests on its row', async () => {
    setup('needle');
    const row = await screen.findByRole('button', { name: 'One1' });
    fireEvent.mouseEnter(row);
    expect(show).toHaveBeenCalledWith(row, 'One.md', { side: 'beside' });
  });
});
