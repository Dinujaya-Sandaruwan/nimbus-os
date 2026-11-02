import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { legacyHash } from '../features/protection/logic/password';
import { InfoProtect, setSheetProtection } from '../features/protection';
import { cellRange } from '../shared/model/address';
import { DEFAULT_PERMISSIONS } from '../shared/model/protection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { useRibbonTabs } from './ribbon/useRibbonTabs';

afterEach(cleanup);

/** The Review tab, and the dialogs it opens. */
function Harness() {
  const tabs = useRibbonTabs();
  return (
    <>
      {tabs.find((tab) => tab.id === 'review')?.content}
      <DialogHost />
    </>
  );
}

function setup() {
  const store = createSheetsStore();
  render(
    <SheetsContext.Provider value={store}>
      <Harness />
    </SheetsContext.Provider>,
  );
  const protection = () => activeSheetOf(store.getState()).protection;
  return { store, protection };
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('Review > Protect', () => {
  it('protects the sheet with what everyone may still do, and unprotects it', async () => {
    const { store, protection } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Protect Sheet' }));
    fireEvent.click(screen.getByLabelText('Format cells'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(protection()?.allow).toEqual({ ...DEFAULT_PERMISSIONS, formatCells: true });
    expect(protection()?.password).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Unprotect Sheet' }));
    expect(protection()).toBeUndefined();
    act(() => store.getState().undo());
    expect(protection()).toBeDefined();
  });

  it('says so when Confirm Password differs', async () => {
    const { protection } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Protect Sheet' }));
    type('Password to unprotect sheet:', 'secret');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await screen.findByRole('dialog', { name: 'Confirm Password' });
    type('Reenter password to proceed.', 'Secret');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(await screen.findByText('Confirmation password is not identical.')).toBeTruthy();
    expect(protection()).toBeUndefined();
  });

  it('asks for the password to unprotect, and keeps protection on a wrong one', async () => {
    const { store, protection } = setup();
    setSheetProtection(store, store.getState().activeSheet, {
      allow: { ...DEFAULT_PERMISSIONS },
      password: { legacy: legacyHash('secret') },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Unprotect Sheet' }));
    type('Password:', 'wrong');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(await screen.findByText(/The password you supplied is not correct/)).toBeTruthy();
    expect(protection()).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    fireEvent.click(screen.getByRole('button', { name: 'Unprotect Sheet' }));
    type('Password:', 'secret');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(protection()).toBeUndefined());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('protects the workbook structure, pressing Protect Workbook', async () => {
    const { store } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Protect Workbook' }));
    expect(screen.getByRole('dialog', { name: 'Protect Structure and Windows' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() =>
      expect(store.getState().engine.workbook.protection).toMatchObject({ structure: true }),
    );
    const button = screen.getByRole('button', { name: 'Protect Workbook' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(store.getState().engine.workbook.protection).toBeUndefined();
  });

  it('asks for an Allow Edit Range’s password before its cells change', async () => {
    const { store } = setup();
    const sheetId = store.getState().activeSheet;
    activeSheetOf(store.getState()).protectedRanges = [
      { name: 'Budget', ranges: [cellRange(0, 0)], password: { legacy: legacyHash('open') } },
    ];
    setSheetProtection(store, sheetId, { allow: { ...DEFAULT_PERMISSIONS } });
    const typeInA1 = () =>
      act(() => store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, 'x')));
    typeInA1();
    await screen.findByRole('dialog', { name: 'Unlock Range' });
    type('Enter password to change this cell:', 'shut');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(await screen.findByText(/The password you supplied is not correct/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    typeInA1();
    await screen.findByRole('dialog', { name: 'Unlock Range' });
    type('Enter password to change this cell:', 'open');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    typeInA1();
    expect(store.getState().engine.getValue(sheetId, 0, 0)).toBe('x');
  });

  it('lists the ranges that may change while the sheet is protected', async () => {
    const { store } = setup();
    const ranges = () => activeSheetOf(store.getState()).protectedRanges;
    fireEvent.click(screen.getByRole('button', { name: 'Allow Edit Ranges' }));
    fireEvent.click(screen.getByRole('button', { name: 'New...' }));
    expect(screen.getByLabelText<HTMLInputElement>('Title:').value).toBe('Range1');
    expect(screen.getByLabelText<HTMLInputElement>('Refers to cells:').value).toBe('=$A$1');
    type('Refers to cells:', 'A1:B2');
    fireEvent.click(screen.getAllByRole('button', { name: 'OK' }).at(-1)!);
    expect(await screen.findByText('=$A$1:$B$2')).toBeTruthy();

    // A second range can't share its title.
    fireEvent.click(screen.getByRole('button', { name: 'New...' }));
    type('Title:', 'range1');
    fireEvent.click(screen.getAllByRole('button', { name: 'OK' }).at(-1)!);
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' }).at(-1)!);

    expect(ranges()).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(ranges()).toEqual([
      { name: 'Range1', ranges: [{ top: 0, left: 0, bottom: 1, right: 1 }] },
    ]);
    act(() => store.getState().undo());
    expect(ranges()).toBeUndefined();
  });

  it('lists the protected sheets on File › Info, each with Unprotect', () => {
    const store = createSheetsStore();
    setSheetProtection(store, store.getState().activeSheet, { allow: { ...DEFAULT_PERMISSIONS } });
    render(
      <SheetsContext.Provider value={store}>
        <InfoProtect />
      </SheetsContext.Provider>,
    );
    const list = screen.getByRole('list', { name: 'Protected sheets' });
    expect(list.textContent).toContain('Sheet1');
    fireEvent.click(screen.getByRole('button', { name: 'Unprotect' }));
    expect(activeSheetOf(store.getState()).protection).toBeUndefined();
    expect(screen.queryByRole('list', { name: 'Protected sheets' })).toBeNull();
  });
});
