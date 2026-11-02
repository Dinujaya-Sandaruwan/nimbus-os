import type { KeyboardEvent } from 'react';

import { auditingKeyDown } from '../features/auditing';
import { functionKeyDown } from '../features/functions/functionKeys';
import { nameKeyDown } from '../features/names/nameKeys';
import type { SheetsStore } from '../shared/store/store';

/**
 * The Formulas tab's keys on the sheet, gathered so the grid asks once:
 * Shift+F3 for Insert Function, F3, Ctrl+F3 and Ctrl+Shift+F3 for the
 * Defined Names dialogs.
 */
export function formulasKeyDown(store: SheetsStore, event: KeyboardEvent): boolean {
  return (
    functionKeyDown(store, event) || nameKeyDown(store, event) || auditingKeyDown(store, event)
  );
}
