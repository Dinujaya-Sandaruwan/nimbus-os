import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';

import { draftSelectionChart, insertChart, selectedChart } from '../features/charts';
import { anchorRect } from '../shared/model/anchor';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { PaneHost } from './PaneHost';
import { useRibbonTabs } from './ribbon/useRibbonTabs';

beforeAll(() => {
  // The colour menus drop down in a Popover, which jsdom has no ResizeObserver for.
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

/** The Format tab's groups, and the pane they open. */
function Harness() {
  const tabs = useRibbonTabs();
  return (
    <>
      {tabs.find((tab) => tab.id === 'chart-format')?.content}
      <PaneHost />
    </>
  );
}

/** A chart of North and South by quarter, inserted and so picked. */
function setup() {
  const store = createSheetsStore();
  const sheetId = store.getState().activeSheet;
  const rows = [
    ['', 'North', 'South'],
    ['Q1', '10', '4'],
    ['Q2', '20', '8'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((cells, row) => cells.forEach((text, col) => tx.enter(sheetId, row, col, text)));
  });
  store.getState().select(cellSelection(1, 1));
  insertChart(store, draftSelectionChart(store.getState()));
  render(
    <SheetsContext.Provider value={store}>
      <Harness />
    </SheetsContext.Provider>,
  );
  const rect = () => {
    const chart = selectedChart(store.getState())?.chart;
    return chart && anchorRect(activeSheetOf(store.getState()), chart.anchor);
  };
  return { store, rect };
}

describe('Chart Format', () => {
  it('picks a part and opens the Format pane at it', () => {
    const { store } = setup();
    const box = screen.getByRole('combobox', { name: 'Chart Elements' });
    const legend = screen.getByRole('option', { name: 'Legend' });
    fireEvent.change(box, { target: { value: legend.getAttribute('value') } });
    expect(selectedChart(store.getState())?.part).toEqual({ kind: 'legend' });
    fireEvent.click(screen.getByRole('button', { name: 'Format Selection' }));
    expect(screen.getByText('Format Legend')).toBeTruthy();
  });

  it('sizes the chart from Shape Width', () => {
    const { rect } = setup();
    expect(rect()?.width).toBe(480);
    const width = screen.getByRole('textbox', { name: 'Shape Width' });
    fireEvent.change(width, { target: { value: '6' } });
    expect(rect()?.width).toBe(576);
  });

  it('closes the Format pane when the chart is let go', () => {
    const { store } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Format Selection' }));
    expect(store.getState().pane).toBe('formatChart');
    act(() => store.getState().select(cellSelection(6, 6)));
    expect(store.getState().pane).toBeNull();
  });
});
