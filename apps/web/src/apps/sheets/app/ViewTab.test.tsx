import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { createWorkbook } from '../shared/model/workbook';
import { rangeSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, type SheetsStore } from '../shared/store/store';

import { Sheets } from './SheetsApp';

afterEach(cleanup);

function setup(): SheetsStore {
  const store = createSheetsStore(createWorkbook());
  store.getState().set({ viewport: { width: 640, height: 400 } });
  const window = { id: 'test', setTitle: vi.fn() } as unknown as WindowHandle;
  render(
    <WindowContext.Provider value={window}>
      <Sheets store={store} />
    </WindowContext.Provider>,
  );
  fireEvent.click(screen.getByRole('tab', { name: 'View' }));
  return store;
}

const group = (label: string) => within(screen.getByRole('region', { name: label }));

describe('the View tab', () => {
  it('hides and shows the formula bar', () => {
    setup();
    expect(screen.getByRole('combobox', { name: 'Name Box' })).toBeTruthy();
    fireEvent.click(group('Show').getByRole('checkbox', { name: 'Formula Bar' }));
    expect(screen.queryByRole('combobox', { name: 'Name Box' })).toBeNull();
    fireEvent.click(group('Show').getByRole('checkbox', { name: 'Formula Bar' }));
    expect(screen.getByRole('combobox', { name: 'Name Box' })).toBeTruthy();
  });

  it('turns gridlines and headings off for the sheet', () => {
    const store = setup();
    fireEvent.click(group('Show').getByRole('checkbox', { name: 'Gridlines' }));
    fireEvent.click(group('Show').getByRole('checkbox', { name: 'Headings' }));
    const sheet = activeSheetOf(store.getState());
    expect(sheet.showGridlines).toBe(false);
    expect(sheet.showHeadings).toBe(false);
    expect(group('Show').getByRole('checkbox', { name: 'Headings' }).ariaChecked).toBe('false');
    expect(document.querySelector('[data-headings="off"]')).not.toBeNull();
  });

  it('greys out Ruler outside Page Layout view', () => {
    setup();
    expect(group('Show').getByRole<HTMLButtonElement>('checkbox', { name: 'Ruler' }).disabled).toBe(
      true,
    );
  });

  it('zooms to 100% and to the selection', () => {
    const store = setup();
    act(() => store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 9, right: 4 })));
    fireEvent.click(group('Zoom').getByRole('button', { name: /Zoom to Selection/ }));
    expect(activeSheetOf(store.getState()).zoom).toBe(200);
    fireEvent.click(group('Zoom').getByRole('button', { name: /100%/ }));
    expect(activeSheetOf(store.getState()).zoom).toBe(100);
  });

  it('fits the selection from the Zoom dialog', () => {
    const store = setup();
    act(() => store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 19, right: 9 })));
    fireEvent.click(group('Zoom').getByRole('button', { name: /^Zoom$/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Fit selection' }));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(activeSheetOf(store.getState()).zoom).toBe(100);
  });

  it('splits the window into panes with bars', () => {
    const store = setup();
    act(() => store.getState().select(rangeSelection({ top: 5, left: 2, bottom: 5, right: 2 })));
    fireEvent.click(group('Window').getByRole('button', { name: /^Split/ }));
    expect(activeSheetOf(store.getState()).split).toMatchObject({ x: 128, y: 100 });
    expect(document.querySelectorAll('[data-pane]')).toHaveLength(4);
    expect(screen.getAllByRole('separator', { name: /split bar/ })).toHaveLength(2);
    fireEvent.doubleClick(screen.getByRole('separator', { name: 'Vertical split bar' }));
    expect(activeSheetOf(store.getState()).split).toMatchObject({ x: 0, y: 100 });
    expect(document.querySelectorAll('[data-pane]')).toHaveLength(2);
  });

  it('shows the sheet in Page Break Preview from the ribbon or the status bar', () => {
    const store = setup();
    act(() =>
      store.getState().transact('Type', (tx) => {
        tx.enter(store.getState().activeSheet, 0, 0, 'x');
        tx.enter(store.getState().activeSheet, 59, 2, 'x');
      }),
    );
    fireEvent.click(group('Workbook Views').getByRole('button', { name: /^Page Break Preview/ }));
    expect(activeSheetOf(store.getState()).view).toBe('pageBreakPreview');
    expect(screen.getAllByText('Page 1').length).toBeGreaterThan(0);
    act(() => store.getState().scrollTo(0, 800));
    expect(screen.getByRole('separator', { name: 'Page break above row 46' })).toBeTruthy();
    const status = within(screen.getByRole('group', { name: 'Views' }));
    expect(status.getByRole('button', { name: 'Page Break Preview' }).ariaPressed).toBe('true');
    fireEvent.click(status.getByRole('button', { name: 'Normal' }));
    expect(activeSheetOf(store.getState()).view).toBeUndefined();
    expect(screen.queryByText('Page 1')).toBeNull();
  });
});
