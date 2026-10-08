import { useEffect, useEffectEvent } from 'react';

import { rangeToA1, sheetPrefix } from '../../shared/model/address';
import { activeSheetOf, useSheetsStore, type SheetsState } from '../../shared/store/store';

/** The selection as a Refers to box writes it: `=Sheet1!$A$1:$B$4`, areas joined by commas. */
export function selectionRef(state: Pick<SheetsState, 'engine' | 'activeSheet' | 'selection'>) {
  const prefix = sheetPrefix(activeSheetOf(state).name);
  return `=${state.selection.ranges.map((range) => prefix + rangeToA1(range, true)).join(',')}`;
}

/**
 * A reference box's link to the sheet, as Excel's: while `active`, selecting
 * cells (on any sheet) writes them into the box through `onRef`.
 */
export function useSelectionRef(active: boolean, onRef: (ref: string) => void): void {
  const store = useSheetsStore();
  const write = useEffectEvent((state: SheetsState) => onRef(selectionRef(state)));
  useEffect(() => {
    if (!active) return;
    return store.subscribe((state, previous) => {
      if (state.selection !== previous.selection || state.activeSheet !== previous.activeSheet)
        write(state);
    });
  }, [store, active]);
}
