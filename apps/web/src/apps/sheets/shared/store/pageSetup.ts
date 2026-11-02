import { pageSetupOf, type SheetPageSetup } from '../model/pageSetup';

import { activeSheetOf, type SheetsStore } from './store';

/** The name DialogHost knows Page Setup by; its target is the tab to open on. */
export const PAGE_SETUP = 'pageSetup';

/** Changes how the active sheet prints, as one undoable step. */
export function changePageSetup(
  store: SheetsStore,
  label: string,
  patch: Partial<SheetPageSetup>,
): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const before = pageSetupOf(sheet);
  const changed = (Object.keys(patch) as (keyof SheetPageSetup)[]).some(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(patch[key]),
  );
  if (!changed) return;
  state.transact(label, (tx) => tx.updateSheet(sheet.id, { pageSetup: { ...before, ...patch } }));
}
