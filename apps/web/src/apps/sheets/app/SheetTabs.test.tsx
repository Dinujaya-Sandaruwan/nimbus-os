import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction, type MenuEntry } from '@/shell/menu/types';

import { SheetTabs } from '../features/sheetTabs/SheetTabs';
import { insertSheet } from '../shared/store/sheetOps';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';

afterEach(() => {
  cleanup();
  useContextMenu.getState().close();
});

function setup(sheets = 1) {
  const store = createSheetsStore();
  for (let i = 1; i < sheets; i++) insertSheet(store);
  store.getState().setActiveSheet(1);
  render(
    <SheetsContext.Provider value={store}>
      <SheetTabs />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  return store;
}

const tabNames = () => screen.getAllByRole('tab').map((tab) => tab.textContent);
const tab = (name: string) => screen.getByRole('tab', { name });

/** Right-clicks a tab and picks `label` from its menu, or from a submenu after `>`. */
function fromMenu(name: string, label: string) {
  fireEvent.contextMenu(tab(name));
  let entries: MenuEntry[] = useContextMenu.getState().menu?.entries ?? [];
  const path = label.split(' > ');
  for (const [depth, part] of path.entries()) {
    const entry = entries.find((each) => isAction(each) && each.label === part);
    if (!entry || !isAction(entry)) throw new Error(`No menu entry ${part}`);
    if (depth === path.length - 1) act(() => entry.onSelect?.());
    else entries = entry.submenu ?? [];
  }
}

describe('sheet tabs', () => {
  it('shows a tab per sheet and the sheet whose tab is clicked', () => {
    const store = setup(3);
    expect(tabNames()).toEqual(['Sheet1', 'Sheet2', 'Sheet3']);
    expect(tab('Sheet1').getAttribute('aria-selected')).toBe('true');
    fireEvent.pointerDown(tab('Sheet3'), { button: 0, pointerId: 1 });
    fireEvent.pointerUp(tab('Sheet3'), { pointerId: 1 });
    expect(activeSheetOf(store.getState()).name).toBe('Sheet3');
    expect(tab('Sheet3').getAttribute('aria-selected')).toBe('true');
  });

  it('adds a sheet after the one showing with New Sheet', () => {
    const store = setup(2);
    fireEvent.click(screen.getByRole('button', { name: 'New sheet' }));
    expect(tabNames()).toEqual(['Sheet1', 'Sheet3', 'Sheet2']);
    expect(activeSheetOf(store.getState()).name).toBe('Sheet3');
  });

  it('renames a sheet on double-click, and says why a name is refused', () => {
    setup(2);
    fireEvent.doubleClick(tab('Sheet1'));
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Sheet name' });
    fireEvent.change(box, { target: { value: 'Budget' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(tabNames()).toEqual(['Budget', 'Sheet2']);
    fireEvent.doubleClick(tab('Sheet2'));
    const again = screen.getByRole<HTMLInputElement>('textbox', { name: 'Sheet name' });
    fireEvent.change(again, { target: { value: 'budget' } });
    fireEvent.keyDown(again, { key: 'Enter' });
    expect(screen.getByRole('dialog').textContent).toContain('That name is already taken');
    expect(tabNames()).toEqual(['Budget', 'Sheet2']);
  });

  it('deletes, hides and unhides sheets from the tab menu', () => {
    const store = setup(3);
    fromMenu('Sheet2', 'Delete');
    expect(tabNames()).toEqual(['Sheet1', 'Sheet3']);
    fromMenu('Sheet1', 'Hide');
    expect(tabNames()).toEqual(['Sheet3']);
    fromMenu('Sheet3', 'Unhide...');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(tabNames()).toEqual(['Sheet1', 'Sheet3']);
    expect(activeSheetOf(store.getState()).name).toBe('Sheet1');
  });

  it('moves or copies a sheet with Move or Copy', () => {
    setup(3);
    fromMenu('Sheet1', 'Move or Copy...');
    fireEvent.click(screen.getByRole('option', { name: '(move to end)' }));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(tabNames()).toEqual(['Sheet2', 'Sheet3', 'Sheet1']);
    fromMenu('Sheet3', 'Move or Copy...');
    fireEvent.click(screen.getByRole('option', { name: 'Sheet2' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Create a copy' }));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(tabNames()).toEqual(['Sheet3 (2)', 'Sheet2', 'Sheet3', 'Sheet1']);
  });

  it('colours a tab from Tab Color', () => {
    const store = setup(2);
    fromMenu('Sheet2', 'Tab Color > Red');
    expect(store.getState().engine.workbook.sheets[1]?.tabColor).toBe('#FF0000');
    fromMenu('Sheet2', 'Tab Color > No Color');
    expect(store.getState().engine.workbook.sheets[1]?.tabColor).toBeNull();
  });
});
