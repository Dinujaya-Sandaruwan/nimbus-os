import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { CF_MANAGE, pickCfAction } from '../features/conditionalFormatting';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';

afterEach(cleanup);

function setup() {
  const store = createSheetsStore();
  const sheetId = store.getState().activeSheet;
  store.getState().set({
    selection: {
      active: { row: 0, col: 0 },
      ranges: [{ top: 0, left: 0, bottom: 4, right: 0 }],
      activeRange: 0,
      anchor: { row: 0, col: 0 },
    },
  });
  render(
    <SheetsContext.Provider value={store}>
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const rules = () => activeSheetOf(store.getState()).conditionalFormats ?? [];
  return { store, sheetId, rules };
}

describe('Home > Conditional Formatting', () => {
  it('adds a gallery rule to the selection at once, undoably', () => {
    const { store, rules } = setup();
    act(() => pickCfAction(store, { kind: 'dataBar', color: '#638EC6', gradient: true }));
    expect(rules()).toHaveLength(1);
    expect(rules()[0]).toMatchObject({
      type: 'dataBar',
      ranges: [{ top: 0, left: 0, bottom: 4, right: 0 }],
    });
    act(() => store.getState().undo());
    expect(rules()).toHaveLength(0);
  });

  it('asks for the value of a Highlight Cells rule', async () => {
    const { store, rules } = setup();
    act(() => pickCfAction(store, { kind: 'quick', quick: 'greaterThan' }));
    const dialog = screen.getByRole('dialog', { name: 'Greater Than' });
    fireEvent.change(within(dialog).getByLabelText('Value'), { target: { value: '10' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
      await Promise.resolve();
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rules()[0]).toMatchObject({ type: 'cellIs', operator: 'greaterThan', formula1: '10' });
  });

  it('clears the rules from the selection or the whole sheet', () => {
    const { store, rules } = setup();
    act(() => pickCfAction(store, { kind: 'dataBar', color: '#638EC6', gradient: true }));
    act(() => pickCfAction(store, { kind: 'iconSet', set: '3Arrows' }));
    expect(rules()).toHaveLength(2);
    act(() => pickCfAction(store, { kind: 'clear', scope: 'sheet' }));
    expect(rules()).toHaveLength(0);
  });

  it('opens the Rules Manager on the sheet’s rules', () => {
    const { store } = setup();
    act(() => pickCfAction(store, { kind: 'dataBar', color: '#638EC6', gradient: true }));
    act(() => store.getState().openDialog(CF_MANAGE));
    expect(
      screen.getByRole('dialog', { name: 'Conditional Formatting Rules Manager' }),
    ).toBeTruthy();
  });
});
