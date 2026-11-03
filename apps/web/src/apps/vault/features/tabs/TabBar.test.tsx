import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import type { MenuAction } from '@/shell/menu/types';

import { DocumentStore } from '../../shared/data/DocumentStore';
import { FakeIo } from '../../shared/data/fake-io';

import { TabBar, type TabBarActions } from './TabBar';
import { NO_TABS, openGraph, openNote } from './tabs';

afterEach(cleanup);

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});

function setup() {
  const io = new FakeIo({ '/v/a.md': 'a', '/v/b.md': 'b' });
  const store = new DocumentStore('/v', io);
  const state = openGraph(openNote(openNote(NO_TABS, 'a.md'), 'b.md', { newTab: true }));
  const actions: { [K in keyof TabBarActions]: ReturnType<typeof vi.fn> } = {
    activate: vi.fn(),
    close: vi.fn(),
    closeOthers: vi.fn(),
    closeToRight: vi.fn(),
    closeAll: vi.fn(),
    move: vi.fn(),
    newTab: vi.fn(),
    reveal: vi.fn(),
    showInFiles: vi.fn(),
  };
  render(<TabBar state={state} store={store} actions={actions as unknown as TabBarActions} />);
  return { store, state, actions };
}

const tabNamed = (name: string) => screen.getByRole('tab', { name });

/** jsdom's drag events carry neither a pointer position nor any data. */
function drag(kind: 'dragStart' | 'dragOver' | 'drop', on: Element, clientX = 0) {
  const event = createEvent[kind](on);
  Object.defineProperty(event, 'clientX', { value: clientX });
  Object.defineProperty(event, 'dataTransfer', {
    value: { setData: vi.fn(), effectAllowed: '', dropEffect: '' },
  });
  fireEvent(on, event);
}

/** Lays the tabs out 100px wide each, as jsdom has no layout of its own. */
function layOutTabs() {
  screen.getAllByRole('tab').forEach((tab, at) => {
    tab.getBoundingClientRect = () =>
      ({ left: at * 100, width: 100, right: (at + 1) * 100 }) as DOMRect;
  });
}

describe('TabBar', () => {
  it('shows each tab, and the one in front', async () => {
    setup();
    expect(await screen.findByRole('tab', { name: 'a' })).toBeInTheDocument();
    expect(tabNamed('b')).toBeInTheDocument();
    expect(tabNamed('Graph')).toHaveAttribute('aria-selected', 'true');
    await act(() => Promise.resolve());
  });

  it('tells apart activating a tab from closing it', async () => {
    const { state, actions } = setup();
    fireEvent.click(tabNamed('a'));
    expect(actions.activate).toHaveBeenCalledWith(state.tabs[0]!.id);
    expect(actions.close).not.toHaveBeenCalled();
    actions.activate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Close a' }));
    expect(actions.close).toHaveBeenCalledWith(state.tabs[0]!.id);
    expect(actions.activate).not.toHaveBeenCalled();
    await act(() => Promise.resolve());
  });

  it('marks a note not saved yet', async () => {
    const { store } = setup();
    await act(() => store.open('a.md'));
    act(() => store.edit('a.md', 'changed'));
    expect(tabNamed('a, not saved yet')).toBeInTheDocument();
    store.dispose();
  });

  it('closes on a middle click, not on a right click', async () => {
    const { state, actions } = setup();
    fireEvent(tabNamed('b'), new MouseEvent('auxclick', { bubbles: true, button: 2 }));
    expect(actions.close).not.toHaveBeenCalled();
    fireEvent(tabNamed('b'), new MouseEvent('auxclick', { bubbles: true, button: 1 }));
    expect(actions.close).toHaveBeenCalledWith(state.tabs[1]!.id);
    await act(() => Promise.resolve());
  });

  it('opens a new tab from the + button', async () => {
    const { actions } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    expect(actions.newTab).toHaveBeenCalledOnce();
    await act(() => Promise.resolve());
  });

  it('keeps the tab in front scrolled into view', async () => {
    setup();
    expect(scrollIntoView).toHaveBeenCalledWith({ inline: 'nearest', block: 'nearest' });
    await act(() => Promise.resolve());
  });

  it('turns the mouse wheel into sideways scrolling', async () => {
    setup();
    const row = screen.getByRole('tablist');
    fireEvent.wheel(row, { deltaY: 40 });
    expect(row.scrollLeft).toBe(40);
    await act(() => Promise.resolve());
  });

  it('offers a menu on right click that acts on that tab', async () => {
    const { state, actions } = setup();
    fireEvent.contextMenu(tabNamed('a'));
    const entries = useContextMenu.getState().menu?.entries as MenuAction[];
    const labelled = (label: string) => entries.find((entry) => entry.label === label);

    labelled('Close Others')?.onSelect?.();
    expect(actions.closeOthers).toHaveBeenCalledWith(state.tabs[0]!.id);
    labelled('Close Tabs to the Right')?.onSelect?.();
    expect(actions.closeToRight).toHaveBeenCalledWith(state.tabs[0]!.id);
    labelled('Reveal in File Tree')?.onSelect?.();
    expect(actions.reveal).toHaveBeenCalledWith('a.md');
    labelled('Show in Files')?.onSelect?.();
    expect(actions.showInFiles).toHaveBeenCalledWith('a.md');

    // The last tab has nothing to its right, and the graph no file to show.
    fireEvent.contextMenu(tabNamed('Graph'));
    const graphEntries = useContextMenu.getState().menu?.entries as MenuAction[];
    expect(graphEntries.find((entry) => entry.label === 'Close Tabs to the Right')?.disabled).toBe(
      true,
    );
    expect(graphEntries.some((entry) => entry.label === 'Show in Files')).toBe(false);
    await act(() => Promise.resolve());
  });

  it('drops a dragged tab where the pointer is', async () => {
    const { state, actions } = setup();
    layOutTabs();
    const row = screen.getByRole('tablist');
    drag('dragStart', tabNamed('a'));
    drag('dragOver', row, 170);
    drag('drop', row, 170);
    expect(actions.move).toHaveBeenCalledWith(state.tabs[0]!.id, 2);
    await act(() => Promise.resolve());
  });

  it('ignores anything dragged in from elsewhere', async () => {
    const { actions } = setup();
    drag('drop', screen.getByRole('tablist'), 10);
    expect(actions.move).not.toHaveBeenCalled();
    await act(() => Promise.resolve());
  });
});
