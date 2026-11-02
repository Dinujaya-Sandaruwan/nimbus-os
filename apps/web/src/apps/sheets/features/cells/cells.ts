import { MAX_COLS, MAX_ROWS, type RangeRef } from '../../shared/model/address';
import { showAlert } from '../../shared/store/alert';
import { permitted, sayProtected, shiftLock } from '../../shared/store/guard';
import { activeRangeOf, isWholeColumns, isWholeRows } from '../../shared/store/selection';
import {
  OVERLAPPING,
  overlapAlong,
  shift,
  shiftEditOf,
  shiftProblem,
  wayFor,
  type ShiftWay,
} from '../../shared/store/shifting';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

/** The names DialogHost knows Insert and Delete's dialogs by. */
export const INSERT_CELLS = 'insertCells';
export const DELETE_CELLS = 'deleteCells';

/**
 * Inserts cells where the selection is, the cells there moving `way`
 * (right, down, or whole rows or columns), as one undoable step. Whole
 * rows or columns selected insert as such. Tells the user, in Excel's
 * words, when it can't. Returns whether it did.
 */
export function insertCells(store: SheetsStore, way: ShiftWay): boolean {
  return shiftRanges(store, store.getState().selection.ranges, way, true);
}

/** Deletes the selected cells, those beyond closing up `way`; see insertCells. */
export function deleteCells(store: SheetsStore, way: ShiftWay): boolean {
  return shiftRanges(store, store.getState().selection.ranges, way, false);
}

function shiftRanges(
  store: SheetsStore,
  given: readonly RangeRef[],
  asked: ShiftWay,
  insert: boolean,
): boolean {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const ways = given.map((range) => wayFor(range, asked));
  const [way] = ways;
  if (!way) return false;
  const ranges = way === 'rows' || way === 'cols' ? unite(given, way) : given;
  if (ways.some((each) => each !== way) || (ranges.length > 1 && overlapAlong(ranges, way))) {
    showAlert(store, OVERLAPPING);
    return false;
  }
  // A protected sheet says, before anything moves, when it keeps its rows and columns.
  const lock = shiftLock(sheet, state.engine.workbook.styles, ranges, way, insert);
  if (lock) {
    sayProtected(state, lock);
    return false;
  }
  const edits = ranges
    .map((range) => shiftEditOf(sheet.id, range, way, insert))
    // Last first, so each leaves the others where they were.
    .sort((a, b) => b.at - a.at);
  for (const edit of edits) {
    const problem = shiftProblem(sheet, edit, state.shifters);
    if (problem) {
      showAlert(store, problem);
      return false;
    }
  }
  const selection = state.selection;
  state.set({ edit: null });
  permitted(() =>
    state.transact(insert ? 'Insert' : 'Delete', (tx) => {
      for (const edit of edits) shift(tx, edit, state.shifters);
    }),
  );
  // The selection stays where it was, over the new cells or those that closed up.
  store.getState().select(selection, { reveal: false });
  return true;
}

/** The rows or columns the selection spans, whole, as Insert Sheet Rows takes them. */
function selectedLines(store: SheetsStore, way: 'rows' | 'cols'): RangeRef[] {
  return store
    .getState()
    .selection.ranges.map((range) =>
      way === 'rows'
        ? { ...range, left: 0, right: MAX_COLS - 1 }
        : { ...range, top: 0, bottom: MAX_ROWS - 1 },
    );
}

/** Insert Sheet Rows and Insert Sheet Columns: whole lines where the selection is. */
export function insertLines(store: SheetsStore, way: 'rows' | 'cols'): boolean {
  return shiftRanges(store, selectedLines(store, way), way, true);
}

/** Delete Sheet Rows and Delete Sheet Columns. */
export function deleteLines(store: SheetsStore, way: 'rows' | 'cols'): boolean {
  return shiftRanges(store, selectedLines(store, way), way, false);
}

/**
 * What Ctrl++ and Ctrl+- do: whole rows or columns selected insert or
 * delete straight away; otherwise the Insert or Delete dialog asks which
 * way the cells go.
 */
export function insertOrAsk(store: SheetsStore, insert: boolean): void {
  const { ranges } = store.getState().selection;
  const whole = ranges.every((range) => isWholeRows(range) || isWholeColumns(range));
  if (whole) {
    if (insert) insertCells(store, 'down');
    else deleteCells(store, 'up');
  } else store.getState().openDialog(insert ? INSERT_CELLS : DELETE_CELLS);
}

/** Ctrl++ (or Ctrl+Shift+=) and Ctrl+-, in Ready mode. Returns whether it handled the key. */
export function cellsKeyDown(
  store: SheetsStore,
  event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; key: string; code: string },
): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || store.getState().edit) return false;
  const plus = event.key === '+' || event.code === 'NumpadAdd';
  const minus = event.key === '-' || event.code === 'NumpadSubtract';
  if (!plus && !minus) return false;
  insertOrAsk(store, plus);
  return true;
}

/** Whole rows or columns, overlapping ones joined. */
function unite(ranges: readonly RangeRef[], way: 'rows' | 'cols'): RangeRef[] {
  const rows = way === 'rows';
  const sorted = [...ranges].sort((a, b) => (rows ? a.top - b.top : a.left - b.left));
  const united: RangeRef[] = [];
  for (const range of sorted) {
    const last = united.at(-1);
    if (last && rows && range.top <= last.bottom)
      united[united.length - 1] = { ...last, bottom: Math.max(last.bottom, range.bottom) };
    else if (last && !rows && range.left <= last.right)
      united[united.length - 1] = { ...last, right: Math.max(last.right, range.right) };
    else united.push({ ...range });
  }
  return united;
}

/**
 * Which way cells go when nothing says: across for a selection taller
 * than wide, else down (or up), as Excel's Insert and Delete buttons and
 * dialogs choose.
 */
export function naturalWay(store: SheetsStore, insert: boolean): ShiftWay {
  const range = activeRangeOf(store.getState().selection);
  const tall = range.bottom - range.top > range.right - range.left;
  if (insert) return tall ? 'right' : 'down';
  return tall ? 'left' : 'up';
}
