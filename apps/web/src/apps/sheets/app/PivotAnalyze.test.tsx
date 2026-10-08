import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  addField,
  draftPivot,
  insertRecommendedPivot,
  PIVOT_FIELDS_PANE,
  selectedPivot,
} from '../features/pivot';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { useRibbonTabs } from './ribbon/useRibbonTabs';

afterEach(cleanup);

/** The contextual tabs' labels, and PivotTable Analyze's groups when it shows. */
function Harness() {
  const tabs = useRibbonTabs();
  const analyze = tabs.find((tab) => tab.id === 'pivot-analyze');
  return (
    <>
      {tabs
        .filter((tab) => tab.contextual)
        .map((tab) => (
          <span key={tab.id}>{tab.label}</span>
        ))}
      {analyze?.content}
    </>
  );
}

/** Sum of Sales by Region at A3 of a new sheet, read from Sheet1, with the active cell on East. */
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
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const value = (row: number, col: number) =>
    store.getState().engine.getValue(activeSheetOf(store.getState()).id, row, col);
  const pivot = () => selectedPivot(store.getState())?.table;
  return { store, source, value, pivot };
}

async function click(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('PivotTable Analyze', () => {
  it('shows while the active cell is in a PivotTable', () => {
    const { store } = setup();
    expect(screen.getByText('PivotTable Analyze')).toBeTruthy();
    expect(screen.getByRole('status', { name: 'Active Field' }).textContent).toBe('Region');
    act(() => store.getState().set({ tab: 'pivot-analyze' }));
    act(() => store.getState().select(cellSelection(20, 20)));
    expect(screen.queryByText('PivotTable Analyze')).toBeNull();
    expect(store.getState().tab).toBe('home');
  });

  it('renames the table from its name box and from Options', async () => {
    const { pivot } = setup();
    const box = screen.getByRole('textbox', { name: 'PivotTable Name:' });
    fireEvent.change(box, { target: { value: 'Sales' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(pivot()?.name).toBe('Sales');
    await click('Options');
    expect(screen.getByText('PivotTable Options')).toBeTruthy();
    fireEvent.change(
      screen.getAllByRole('textbox', { name: 'PivotTable Name:' })[1]!,
      {
        target: { value: 'By Region' },
      },
    );
    await click('OK');
    expect(pivot()?.name).toBe('By Region');
    expect(screen.queryByText('PivotTable Options')).toBeNull();
  });

  it('refreshes from the source and toggles the field headers and list', async () => {
    const { store, source, value, pivot } = setup();
    act(() => store.getState().transact('Typing', (tx) => tx.enter(source, 1, 1, '15')));
    expect(value(3, 1)).toBe(30);
    await click('Refresh');
    expect(value(3, 1)).toBe(35);
    await click('Field Headers');
    expect(pivot()?.options.showHeaders).toBe(false);
    // A new table shows its Fields pane, as in Excel.
    expect(store.getState().pane).toBe(PIVOT_FIELDS_PANE);
    await click('Field List');
    expect(store.getState().pane).toBeNull();
    await click('Field List');
    expect(store.getState().pane).toBe(PIVOT_FIELDS_PANE);
  });
});
