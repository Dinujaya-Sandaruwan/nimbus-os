/**
 * Data > Remove Duplicates, Text to Columns and Flash Fill, working on
 * what the cells display as Excel does. Nothing here touches a store:
 * each tool hands back `CellWrite`s, which the app applies inside one
 * engine batch (`setCell`, then the style or number format).
 *
 * - Remove Duplicates: `toolRange(sheet, selection)` finds the range
 *   (`EMPTY_RANGE_MESSAGE` when it holds nothing; when it has
 *   `expandable`, show `ExpandSelectionDialog` first), then
 *   `RemoveDuplicatesDialog`. Its `onRemove` gets the options for
 *   `removeDuplicates(workbook, sheet, range, options)`: apply `writes`,
 *   clear `clears`, and show `message` in a `MessageBox`.
 * - Text to Columns: `ONE_COLUMN_MESSAGE` for a selection wider than one
 *   column; otherwise `TextToColumnsWizard` with `sourceLines(...)` and
 *   `defaultTextToColumns(source)`. Its `onFinish` settings go to
 *   `textToColumns(workbook, sheet, source, options)`; when it
 *   `replaces`, ask `REPLACE_PROMPT` in a `MessageBox` with Cancel.
 * - Flash Fill (Ctrl+E): `flashFill(workbook, sheet, active)` fills the
 *   active cell's column, or gives `FLASH_FILL_MESSAGE` for a
 *   `MessageBox`; its `message` is the status bar's count.
 */
export { anyContent, displayText, type CellWrite } from './cells';
export { DEFAULT_NUMBER_SETTINGS, type ColumnFormat, type NumberSettings } from './convert';
export { ExpandSelectionDialog } from './ExpandSelectionDialog';
export { FLASH_FILL_MESSAGE, flashFill, type FlashFillResult } from './flashFill';
export { MessageBox } from './MessageBox';
export { EMPTY_RANGE_MESSAGE, currentRegion, toolRange } from './region';
export {
  removeDuplicates,
  removeDuplicatesMessage,
  type RemoveDuplicatesOptions,
  type RemoveDuplicatesResult,
} from './removeDuplicates';
export { RemoveDuplicatesDialog } from './RemoveDuplicatesDialog';
export { DEFAULT_DELIMITERS, type Delimiters } from './split';
export {
  ONE_COLUMN_MESSAGE,
  REPLACE_PROMPT,
  defaultTextToColumns,
  sourceLines,
  textToColumns,
  type TextToColumnsOptions,
  type TextToColumnsResult,
} from './textToColumns';
export { TextToColumnsWizard } from './TextToColumnsWizard';
export {
  DUPLICATES_EXPAND,
  REMOVE_DUPLICATES,
  TEXT_REPLACE,
  TEXT_TO_COLUMNS,
  applyWrites,
  flashFillKeyDown,
  openRemoveDuplicates,
  openTextToColumns,
  runFlashFill,
  runRemoveDuplicates,
} from './dataToolCommands';
export { FlashFillButton, RemoveDuplicatesButton, TextToColumnsButton } from './DataToolButtons';
export {
  DuplicatesExpandHost,
  RemoveDuplicatesHost,
  TextReplaceHost,
  TextToColumnsHost,
} from './DataToolHosts';
