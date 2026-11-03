import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import type { MenuAction } from '@/shell/menu/types';

import { DocumentStore } from '../../shared/data/DocumentStore';
import { FakeIo } from '../../shared/data/fake-io';

import { TabBar, type TabBarActions } from './TabBar';
import { NO_TABS, openGraph, openNote } from './tabs';

afterEach(cleanup);

beforeEach(() => {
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

  describe('when they don’t all fit', () => {
    let resized: (() => void) | null = null;
    const widths = { client: 300, scroll: 300 };

    beforeEach(() => {
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            resized = callback;
          }
          observe() {
            return undefined;
          }
          disconnect() {
            return undefined;
          }
        },
      );
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => widths.client);
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => widths.scroll);
      // Each tab is 100 wide, in the order they're in, the row starting at 0.
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        const row = screen.getByRole('tablist');
        const tabs = [...row.querySelectorAll('[data-tab]')];
        const at = tabs.indexOf(this);
        return at === -1
          ? new DOMRect(0, 0, 100, 32)
          : new DOMRect(at * 100 - row.scrollLeft, 0, 100, 32);
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      widths.client = 300;
      widths.scroll = 300;
    });

    const settle = () => act(() => new Promise((done) => requestAnimationFrame(done)));

    it('scrolls the tab in front into view', () => {
      widths.client = 200;
      setup();
      expect(screen.getByRole('tablist').scrollLeft).toBeGreaterThan(0);
    });

    it('scrolls it back into view when the row narrows', () => {
      const { state, actions } = setup();
      expect(actions.activate).not.toHaveBeenCalled();
      const row = screen.getByRole('tablist');
      expect(state.active).not.toBeNull();
      widths.client = 100;
      widths.scroll = 300;
      row.scrollLeft = 0;
      act(() => resized?.());
      expect(row.scrollLeft).toBe(200);
    });

    it('offers every tab in a list, only when some are out of view', async () => {
      setup();
      await settle();
      expect(screen.queryByRole('button', { name: 'All open tabs' })).toBeNull();
      widths.client = 200;
      act(() => resized?.());
      fireEvent.click(screen.getByRole('button', { name: 'All open tabs' }));
      const entries = useContextMenu.getState().menu?.entries ?? [];
      expect((entries as MenuAction[]).map(({ label, checked }) => [label, checked])).toEqual([
        ['a', false],
        ['b', false],
        ['Graph', true],
      ]);
    });

    it('activates what’s picked from the list', () => {
      widths.client = 200;
      const { actions, state } = setup();
      act(() => resized?.());
      fireEvent.click(screen.getByRole('button', { name: 'All open tabs' }));
      const entries = useContextMenu.getState().menu?.entries ?? [];
      (entries as MenuAction[])[0]?.onSelect?.();
      expect(actions.activate).toHaveBeenCalledWith(state.tabs[0]?.id);
    });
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
