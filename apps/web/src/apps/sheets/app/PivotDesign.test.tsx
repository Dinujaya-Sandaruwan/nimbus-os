import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction, type MenuAction } from '@/shell/menu/types';

import { addField, draftPivot, insertRecommendedPivot, selectedPivot } from '../features/pivot';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { useRibbonTabs } from './ribbon/useRibbonTabs';

beforeAll(() => {
  // The menus and the styles gallery drop down in a Popover, which jsdom has no ResizeObserver for.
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

/** PivotTable Design's groups. */
function Harness() {
  const tabs = useRibbonTabs();
  return <>{tabs.find((tab) => tab.id === 'pivot-design')?.content}</>;
}

/** Sum of Sales by Region at A3 of a new sheet, with the active cell on East. */
function setup() {
  const store = createSheetsStore();
  const source = store.getState().activeSheet;
  const rows = [
    ['Region', 'Sales'],
    ['East', '10'],
    ['East', '20'],
    ['West', '30'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((cells, row) => cells.forEach((text, col) => tx.enter(source, row, col, text)));
  });
  store.getState().select(cellSelection(1, 0));
  const draft = draftPivot(store);
  if ('error' in draft) throw new Error(draft.error);
  const { cache, table } = draft.made;
  insertRecommendedPivot(
    store,
    draft.source,
    addField(cache, addField(cache, table, 0, 'rows'), 1, 'data'),
  );
  store.getState().select(cellSelection(3, 0));
  render(
    <SheetsContext.Provider value={store}>
      <Harness />
    </SheetsContext.Provider>,
  );
  const value = (row: number, col: number) =>
    store.getState().engine.getValue(activeSheetOf(store.getState()).id, row, col);
  const pivot = () => selectedPivot(store.getState())?.table;
  return { store, value, pivot };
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

describe('PivotTable Design', () => {
  it('turns grand totals off and lays the table out in tabular form', async () => {
    const { value, pivot } = setup();
    expect(value(5, 0)).toBe('Grand Total');
    await pick('Grand Totals', 'Off for Rows and Columns');
    expect(value(5, 0)).toBeNull();
    await pick('Report Layout', 'Show in Tabular Form');
    expect(pivot()?.fields[0]?.layout).toBe('tabular');
    expect(value(2, 0)).toBe('Region');
  });

  it('bands rows and picks a style from the gallery', async () => {
    const { pivot } = setup();
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: 'Banded Rows' }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(pivot()?.style.rowStripes).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'PivotTable Styles' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Pivot Style Medium 9' }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(pivot()?.style.name).toBe('PivotStyleMedium9');
    expect(screen.queryByRole('group', { name: 'PivotTable Styles' })).toBeNull();
  });
});
