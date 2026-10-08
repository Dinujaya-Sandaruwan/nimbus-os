import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';

import { draftSelectionChart, insertChart, selectedChart } from '../features/charts';
import { cellSelection } from '../shared/store/selection';
import { createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { useRibbonTabs } from './ribbon/useRibbonTabs';

beforeAll(() => {
  // The galleries drop down in a Popover, which jsdom has no ResizeObserver for.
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

/** The tabs showing, Chart Design's groups, and the dialogs they open. */
function Harness() {
  const tabs = useRibbonTabs();
  return (
    <>
      <p>{tabs.map((tab) => tab.label).join(', ')}</p>
      {tabs.find((tab) => tab.id === 'chart-design')?.content}
      <DialogHost />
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
    ['Q3', '30', '9'],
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
  const chart = () => selectedChart(store.getState())?.chart;
  return { store, chart };
}

describe('Chart Design', () => {
  it('shows while a chart is picked, and goes when a cell is', () => {
    const { store } = setup();
    expect(store.getState().tab).toBe('chart-design');
    expect(screen.getByText(/Chart Design/)).toBeTruthy();
    act(() => store.getState().select(cellSelection(8, 8)));
    expect(screen.queryByText(/Chart Design/)).toBeNull();
    expect(store.getState().tab).toBe('home');
  });

  it('switches rows and columns', () => {
    const { chart } = setup();
    expect(chart()?.series).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Switch Row/Column' }));
    expect(chart()?.series).toHaveLength(3);
  });

  it('changes the chart type from Change Chart Type', () => {
    const { chart } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Change Chart Type' }));
    expect(screen.getByRole('dialog', { name: 'Change Chart Type' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(chart()?.type).toBe('column');
  });

  it('opens Select Data Source on the chart', () => {
    const { chart } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Select Data' }));
    expect(screen.getByRole('dialog', { name: 'Select Data Source' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(chart()?.series).toHaveLength(2);
  });
});
