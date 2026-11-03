import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NO_FACTS } from '../../shared/markdown/facts';
import type { IndexSnapshot, VaultFile } from '../../shared/types';

import { SearchPanel } from './SearchPanel';

afterEach(cleanup);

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

function setup(query: string, patch?: Partial<IndexSnapshot>) {
  const open = vi.fn(() => Promise.resolve());
  const onQueryChange = vi.fn();
  render(
    <SearchPanel
      snapshot={snapshot(patch)}
      index={{ textOf: (rel) => TEXTS[rel] ?? null }}
      nav={{ open, follow: vi.fn(), search: vi.fn() }}
      query={query}
      onQueryChange={onQueryChange}
      focusSignal={0}
    />,
  );
  return { open, onQueryChange };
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
    expect(open).toHaveBeenCalledWith('One.md', { line: 1, newTab: false });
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
});
