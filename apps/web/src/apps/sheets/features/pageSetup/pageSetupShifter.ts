import { useEffect } from 'react';

import type { ShiftEdit } from '../../shared/engine/adjust';
import type { IndexSpan, SheetPageSetup } from '../../shared/model/pageSetup';
import type { Shifter } from '../../shared/store/shifting';
import { useSheetsStore } from '../../shared/store/store';

type Span = IndexSpan;

/** A run of lines after whole lines are inserted or deleted; null when none are left. */
export function shiftSpan(span: Span, edit: Pick<ShiftEdit, 'type' | 'at' | 'count'>): Span | null {
  const { at, count, type } = edit;
  if (type === 'insert')
    return {
      first: span.first >= at ? span.first + count : span.first,
      last: span.last >= at ? span.last + count : span.last,
    };
  const end = at + count;
  const place = (line: number) => (line < at ? line : line >= end ? line - count : at);
  if (span.first >= at && span.last < end) return null;
  const first = place(span.first);
  const last = span.last >= end ? span.last - count : Math.min(span.last, at - 1);
  return { first, last };
}

/** A sheet's manual breaks after whole lines are inserted or deleted. */
export function shiftBreaks(
  breaks: readonly number[],
  edit: Pick<ShiftEdit, 'type' | 'at' | 'count'>,
): number[] {
  const { at, count, type } = edit;
  if (type === 'insert') return breaks.map((line) => (line >= at ? line + count : line));
  return breaks
    .filter((line) => line < at || line >= at + count)
    .map((line) => (line >= at + count ? line - count : line));
}

function shiftSetup(setup: SheetPageSetup, edit: ShiftEdit): SheetPageSetup {
  const rows = edit.axis === 'rows';
  const titleSpan = rows ? setup.titleRows : setup.titleCols;
  const titles = titleSpan && shiftSpan(titleSpan, edit);
  let printArea = setup.printArea;
  if (printArea) {
    const moved = shiftSpan(
      rows
        ? { first: printArea.top, last: printArea.bottom }
        : { first: printArea.left, last: printArea.right },
      edit,
    );
    printArea =
      moved &&
      (rows
        ? { ...printArea, top: moved.first, bottom: moved.last }
        : { ...printArea, left: moved.first, right: moved.last });
  }
  return { ...setup, printArea, ...(rows ? { titleRows: titles } : { titleCols: titles }) };
}

/**
 * Page setup's part in Insert and Delete: the print area, print titles and
 * manual breaks stay with the rows and columns they were set on. Inserting
 * or deleting cells rather than whole lines leaves them where they are.
 */
export const pageSetupShifter: Shifter = {
  problem: () => null,
  prepare: (sheet, edit) => {
    if (edit.span) return {};
    const { pageSetup, pageBreaks } = sheet;
    if (!pageSetup && !pageBreaks) return {};
    return {
      tx: (tx) =>
        tx.updateSheet(edit.sheetId, {
          ...(pageSetup && { pageSetup: shiftSetup(pageSetup, edit) }),
          ...(pageBreaks && {
            pageBreaks: {
              rows: edit.axis === 'rows' ? shiftBreaks(pageBreaks.rows, edit) : pageBreaks.rows,
              cols: edit.axis === 'cols' ? shiftBreaks(pageBreaks.cols, edit) : pageBreaks.cols,
            },
          }),
        }),
    };
  },
};

/** Puts page setup in the store's shifters while the grid shows. */
export function usePageSetupShifts(): void {
  const store = useSheetsStore();
  useEffect(() => {
    const { shifters, set } = store.getState();
    set({ shifters: [...shifters, pageSetupShifter] });
    return () => {
      const state = store.getState();
      state.set({ shifters: state.shifters.filter((each) => each !== pageSetupShifter) });
    };
  }, [store]);
}
