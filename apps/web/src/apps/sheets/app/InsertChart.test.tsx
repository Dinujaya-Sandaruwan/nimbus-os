import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction, type MenuAction } from '@/shell/menu/types';

import { selectedChart } from '../features/charts';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { useRibbonTabs } from './ribbon/useRibbonTabs';

beforeAll(() => {
  // The menus drop down in a Popover, which jsdom has no ResizeObserver for.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
});
afterEach(() => {
  cleanup();
  useContextMenu.getState().close();
});

/** The Insert tab, and the dialogs it opens. */
function Harness() {
  const tabs = useRibbonTabs();
  return (
    <WindowContext.Provider value={{ id: 'test' } as unknown as WindowHandle}>
      {tabs.find((tab) => tab.id === 'insert')?.content}
      <DialogHost />
    </WindowContext.Provider>
  );
}

/** Sales by quarter in A1:C4, with the active cell in them. */
function setup() {
  const store = createSheetsStore();
  const sheetId = store.getState().activeSheet;
  const rows = [
    ['', 'North', 'South'],
    ['Q1', '10', '4'],
    ['Q2', '20', '8'],
    ['Q3', '30', '9'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((cells, row) => cells.forEach((text, col) => tx.enter(sheetId, row, col, text)));
  });
  store.getState().select(cellSelection(1, 1));
  render(
    <SheetsContext.Provider value={store}>
      <Harness />
    </SheetsContext.Provider>,
  );
  const charts = () => activeSheetOf(store.getState()).charts ?? [];
  return { store, charts };
}

async function pick(menu: string, item: string) {
  fireEvent.click(screen.getByRole('button', { name: menu }));
  const entry = useContextMenu
    .getState()
    .menu?.entries.find((each): each is MenuAction => isAction(each) && each.label === item);
  if (!entry) throw new Error(`No ${item} entry`);
  await act(async () => {
    entry.onSelect?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('Insert > Charts', () => {
  it('puts a chart of the type picked straight in, and picks it', async () => {
    const { store, charts } = setup();
    await pick('Insert Line or Area Chart', 'Stacked Line');
    expect(charts()).toHaveLength(1);
    expect(charts()[0]).toMatchObject({ type: 'line', grouping: 'stacked' });
    expect(charts()[0]?.series).toHaveLength(2);
    expect(selectedChart(store.getState())?.chart.id).toBe(charts()[0]?.id);
  });

  it('inserts the recommended chart from Insert Chart', () => {
    const { charts } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Recommended Charts' }));
    expect(screen.getByRole('dialog', { name: 'Insert Chart' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(charts()).toHaveLength(1);
  });

  it('opens Insert Chart on All Charts from a More item', async () => {
    const { store } = setup();
    await pick('Insert Pie or Doughnut Chart', 'More Pie Charts...');
    expect(store.getState().dialogTarget).toBe('all:pie');
    expect(screen.getByRole('tab', { name: 'All Charts', selected: true })).toBeTruthy();
  });
});
