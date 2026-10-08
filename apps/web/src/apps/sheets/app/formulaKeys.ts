import type { KeyboardEvent } from 'react';

import { functionKeyDown } from '../features/functions/functionKeys';
import type { SheetsStore } from '../shared/store/store';

/**
 * The Formulas tab's keys on the sheet, and Find & Select's, gathered so
 * the grid asks once: Shift+F3 for Insert Function.
 */
export function formulasKeyDown(store: SheetsStore, event: KeyboardEvent): boolean {
  return functionKeyDown(store, event);
}
