import type { SheetsStore } from './store';

/** The dialog name of Sheets' message box: a message and an OK button. */
export const ALERT = 'alert';

/** Tells the user why something can't be done, in Excel's words, as its message boxes do. */
export function showAlert(store: SheetsStore, message: string): void {
  store.getState().openDialog(ALERT, message);
}
