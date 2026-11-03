import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LinkGraph } from '../shared/links';
import type { IndexSnapshot, VaultFile, VaultNavigator } from '../shared/types';

import { HomePane } from './HomePane';

const file = (rel: string, mtime: number): [string, VaultFile] => [
  rel,
  {
    rel,
    name: rel.slice(rel.lastIndexOf('/') + 1),
    id: 1,
    size: 1,
    mtime,
    isNote: rel.endsWith('.md'),
  },
];

const snapshot = (over: Partial<IndexSnapshot> = {}): IndexSnapshot =>
  ({
    root: '/home/me/My vault',
    status: 'ready',
    error: null,
    isVault: true,
    listed: true,
    folders: new Set(['', 'Work', 'Work/Old']),
    files: new Map([
      file('Top.md', Date.now() - 1000),
      file('Work/Plan.md', Date.now() - 3 * 60_000),
      file('Work/Old/Early.md', 1000),
      file('image.png', Date.now()),
    ]),
    facts: new Map(),
    progress: null,
    filesVersion: 1,
    notesVersion: 1,
    ...over,
  }) as unknown as IndexSnapshot;

const links = {
  outgoing: new Map([
    ['Top.md', [{}, {}]],
    ['Work/Plan.md', [{}]],
  ]),
  backlinks: new Map(),
  unresolved: new Map(),
  tags: new Map([['one', new Set()]]),
} as unknown as LinkGraph;

function show(over: Partial<IndexSnapshot> = {}, recents: string[] = []) {
  const open = vi.fn(() => Promise.resolve());
  const onToday = vi.fn(() => Promise.resolve());
  const nav = { open } as unknown as VaultNavigator;
  render(
    <HomePane
      snapshot={snapshot(over)}
      links={links}
      recents={recents}
      nav={nav}
      onSwitcher={vi.fn()}
      onNewNote={vi.fn(() => Promise.resolve())}
      onToday={onToday}
    />,
  );
  return { open, onToday };
}

const rows = () =>
  within(screen.getByRole('list', { name: 'Recent notes' })).getAllByRole('button');

afterEach(cleanup);

describe('HomePane', () => {
  it('names the vault and counts what is in it', () => {
    show();
    expect(screen.getByRole('heading', { name: 'My vault' })).toBeTruthy();
    const stats = screen.getByLabelText('This vault').textContent;
    expect(stats).toContain('3notes');
    expect(stats).toContain('2folders');
    expect(stats).toContain('1tag');
    expect(stats).toContain('3links');
  });

  it('shows each recent note with its folder and age, and opens it', () => {
    const { open } = show();
    const plan = rows().find((row) => row.textContent.startsWith('Plan'));
    expect(plan?.textContent).toBe('PlanWork3 min');
    if (plan) fireEvent.click(plan);
    expect(open).toHaveBeenCalledWith('Work/Plan.md');
  });

  it('lists the newest first, so the ages read in order, and skips what has gone', () => {
    show({}, ['Work/Old/Early.md', 'Gone.md', 'Work/Plan.md']);
    expect(rows().map((row) => row.title)).toEqual(['Top.md', 'Work/Plan.md', 'Work/Old/Early.md']);
  });

  it('opens today’s note', async () => {
    const { onToday } = show();
    fireEvent.click(screen.getByRole('button', { name: /Today/ }));
    await waitFor(() => expect(onToday).toHaveBeenCalledOnce());
  });

  it('says it is still looking while the vault is listed', () => {
    show({ listed: false });
    expect(screen.getByRole('status').textContent).toMatch(/Finding notes/);
    expect(screen.queryByLabelText('This vault')).toBeNull();
  });

  it('explains an empty vault', () => {
    show({ files: new Map(), folders: new Set() });
    expect(screen.getByText(/no notes yet/)).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });
});
