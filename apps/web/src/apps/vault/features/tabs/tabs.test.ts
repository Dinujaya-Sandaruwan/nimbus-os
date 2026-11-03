import { describe, expect, it } from 'vitest';

import {
  activate,
  activeTab,
  closeTab,
  cycleTab,
  fromStored,
  goBack,
  goForward,
  NO_TABS,
  openGraph,
  openNote,
  removePath,
  renamePath,
  setMode,
  toStored,
  type TabsState,
} from './tabs';

const rels = (state: TabsState) => state.tabs.map((tab) => tab.rel);
const front = (state: TabsState) => activeTab(state)?.rel;

describe('tabs', () => {
  it('replaces the note in front, keeping it in that tab’s history', () => {
    let state = openNote(NO_TABS, 'a.md');
    state = openNote(state, 'b.md');
    expect(rels(state)).toEqual(['b.md']);
    expect(activeTab(state)?.back).toEqual(['a.md']);
    state = goBack(state);
    expect(front(state)).toBe('a.md');
    state = goForward(state);
    expect(front(state)).toBe('b.md');
    expect(goForward(state)).toBe(state);
  });

  it('forgets where it could go forward to once it goes somewhere new', () => {
    let state = openNote(openNote(NO_TABS, 'a.md'), 'b.md');
    state = openNote(goBack(state), 'c.md');
    expect(activeTab(state)?.forward).toEqual([]);
    expect(activeTab(state)?.back).toEqual(['a.md']);
  });

  it('opens a new tab beside the current one when asked', () => {
    let state = openNote(NO_TABS, 'a.md');
    state = openNote(state, 'c.md', { newTab: true });
    state = activate(state, state.tabs[0]!.id);
    state = openNote(state, 'b.md', { newTab: true });
    expect(rels(state)).toEqual(['a.md', 'b.md', 'c.md']);
    expect(front(state)).toBe('b.md');
  });

  it('comes to a note already open instead of opening it twice', () => {
    let state = openNote(NO_TABS, 'a.md');
    state = openNote(state, 'b.md', { newTab: true });
    state = openNote(state, 'a.md', { target: { line: 4 } });
    expect(rels(state)).toEqual(['a.md', 'b.md']);
    expect(front(state)).toBe('a.md');
    expect(activeTab(state)?.target).toMatchObject({ line: 4 });
  });

  it('asks to go to the same place again as a new request', () => {
    const first = openNote(NO_TABS, 'a.md', { target: { heading: 'H' } });
    const second = openNote(first, 'a.md', { target: { heading: 'H' } });
    expect(activeTab(second)?.target).not.toBe(activeTab(first)?.target);
    expect(activeTab(second)?.target?.nonce).not.toBe(activeTab(first)?.target?.nonce);
  });

  it('moves to a neighbour when the tab in front closes', () => {
    let state = openNote(NO_TABS, 'a.md');
    state = openNote(state, 'b.md', { newTab: true });
    state = openNote(state, 'c.md', { newTab: true });
    state = activate(state, state.tabs[1]!.id);
    state = closeTab(state, state.active!);
    expect(front(state)).toBe('c.md');
    state = closeTab(state, state.active!);
    expect(front(state)).toBe('a.md');
    state = closeTab(state, state.active!);
    expect(state.active).toBeNull();
  });

  it('goes round when cycling', () => {
    let state = openNote(NO_TABS, 'a.md');
    state = openNote(state, 'b.md', { newTab: true });
    state = cycleTab(state, 1);
    expect(front(state)).toBe('a.md');
    state = cycleTab(state, -1);
    expect(front(state)).toBe('b.md');
  });

  it('keeps one graph tab, and never opens a note over it', () => {
    let state = openGraph(NO_TABS);
    state = openGraph(state);
    expect(state.tabs).toHaveLength(1);
    state = openNote(state, 'a.md');
    expect(state.tabs.map((tab) => tab.kind)).toEqual(['graph', 'note']);
  });

  it('follows a file or folder that moves, history included', () => {
    let state = openNote(NO_TABS, 'old/a.md');
    state = openNote(state, 'old/b.md');
    state = renamePath(state, 'old', 'new');
    expect(front(state)).toBe('new/b.md');
    expect(activeTab(state)?.back).toEqual(['new/a.md']);
    expect(rels(renamePath(state, 'new/b.md', 'c.md'))).toEqual(['c.md']);
    expect(rels(renamePath(state, 'ne', 'x'))).toEqual(['new/b.md']);
  });

  it('closes tabs on a file that went away', () => {
    let state = openNote(NO_TABS, 'dir/a.md');
    state = openNote(state, 'b.md', { newTab: true });
    state = openNote(state, 'dir/c.md');
    state = removePath(state, 'dir');
    expect(state.tabs).toEqual([]);
  });

  it('remembers tabs, dropping notes that are gone', () => {
    let state = openNote(NO_TABS, 'a.md');
    state = openNote(state, 'gone.md', { newTab: true });
    state = openNote(state, 'b.md', { newTab: true });
    state = setMode(state, state.active!, 'edit');
    const stored = JSON.parse(JSON.stringify(toStored(state))) as unknown;
    const restored = fromStored(stored, (rel) => rel !== 'gone.md');
    expect(rels(restored)).toEqual(['a.md', 'b.md']);
    expect(front(restored)).toBe('b.md');
    expect(fromStored('nonsense', () => true)).toEqual(NO_TABS);
    expect(fromStored({ tabs: [1, { rel: 3 }] }, () => true).tabs).toEqual([]);
  });

  it('never comes back to the graph, even if that was in front when it closed', () => {
    let state = openNote(NO_TABS, 'a.md');
    state = openNote(state, 'b.md', { newTab: true });
    state = openGraph(state);
    const restored = fromStored(JSON.parse(JSON.stringify(toStored(state))), () => true);
    expect(rels(restored)).toEqual(['a.md', 'b.md']);
    expect(front(restored)).toBe('b.md');

    const onlyGraph = fromStored(toStored(openGraph(NO_TABS)), () => true);
    expect(onlyGraph.tabs).toEqual([]);
    expect(onlyGraph.active).toBeNull();
  });

  it('drops graph tabs from tabs saved by earlier versions', () => {
    const graphInFront = { tabs: [{ rel: '', kind: 'graph' }], at: 0 };
    expect(fromStored(graphInFront, () => true).tabs).toEqual([]);

    const mixed = {
      tabs: [
        { rel: 'a.md', kind: 'note' },
        { rel: '', kind: 'graph' },
        { rel: 'b.md', kind: 'note' },
      ],
      at: 2,
    };
    const restored = fromStored(mixed, () => true);
    expect(rels(restored)).toEqual(['a.md', 'b.md']);
    expect(front(restored)).toBe('b.md');
  });
});
