import type { KeyboardEvent } from 'react';

import { openInsertFunction } from '../../shared/store/formulaInsert';
import type { SheetsStore } from '../../shared/store/store';

/** Shift+F3 on the sheet: Insert Function, or Function Arguments on the cell's formula. */
export function functionKeyDown(store: SheetsStore, event: KeyboardEvent): boolean {
  if (event.key !== 'F3' || !event.shiftKey || event.ctrlKey || event.metaKey || event.altKey)
    return false;
  openInsertFunction(store);
  return true;
}
