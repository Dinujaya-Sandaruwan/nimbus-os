/**
 * Data > Sort, Sort A to Z and Z to A, and the right-click Sort menu,
 * ordering values as Excel does. Nothing here touches a store: the app
 * finds the target, opens the dialogs with plain props and applies the
 * result inside one engine batch.
 *
 * - `sortTarget(sheet, selection, styles)` picks the range (a table, an
 *   AutoFilter or the current region) or Excel's error; when it has
 *   `expanded`, show `SortWarningDialog` first.
 * - `quickSortState(...)` is the one-click sort; `SortDialog` builds one
 *   from levels (give it `sortKeys` and `colorsInLine` through its
 *   callbacks).
 * - `sortRange(sheet, state, options)` works the sort out and
 *   `applySortResult(sheet, result, engine.setCell, target.owner)` writes it.
 * - `sortXlsx` keeps a sheet's last sort in `.xlsx` files.
 */
export { compareText, compareValues, valueComparer, type ValueOrder } from './compare';
export { colorHex, colorsInLine, sameColor } from './colors';
export {
  BUILTIN_LISTS,
  isBuiltinList,
  listFromRange,
  listLabel,
  parseListEntries,
} from './customLists';
export {
  NO_KEY_MESSAGE,
  duplicateMessage,
  sortKeys,
  type KeyKind,
  type LevelDraft,
  type SortKey,
} from './levels';
export { dataRange, quickSortState, type QuickSort } from './quickSort';
export {
  MULTIPLE_SELECTIONS_MESSAGE,
  NO_RANGE_MESSAGE,
  currentRegion,
  guessHeader,
  sortTarget,
  type SortTarget,
} from './region';
export {
  ARRAY_MESSAGE,
  MERGED_MESSAGE,
  applySortResult,
  sortRange,
  type CellIcon,
  type SortOptions,
  type SortResult,
  type SortedCell,
} from './sort';
export { sortXlsx } from './sortXlsx';
export { CustomListsDialog } from './CustomListsDialog';
export { SortDialog, type SortDialogProps } from './SortDialog';
export { SortOptionsDialog, type SortChoices } from './SortOptionsDialog';
export { SORT_WARNING_MESSAGE, SortWarningDialog } from './SortWarningDialog';
export {
  SORT_DIALOG,
  SORT_WARNING,
  applySort,
  openSortDialog,
  quickSort,
  runQuickSort,
  type SortWarningTarget,
} from './sortCommands';
export { QuickSortButtons, SortButton } from './SortButtons';
export { SortHost, SortWarningHost } from './SortDialogHosts';
export { sortCellMenu } from './sortMenu';
