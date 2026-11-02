/**
 * Excel workbooks in and out of `.xlsx` files (and `.xlsm` and `.xltx` on
 * reading). The file commands call these; nothing here touches the UI.
 *
 * - `readXlsx(bytes)` resolves to `{ workbook, recalculate }`; when
 *   `recalculate` is set, call `engine.calculateFull()` once an Engine has
 *   the workbook. It rejects with an `XlsxError` when the file can't be read.
 * - `writeXlsx(workbook, options?)` returns the file's bytes.
 * - Both take `options.extensions`: features' own shares of the file
 *   (hyperlinks, conditional formats, comments), as
 *   shared/ooxml/extension.ts describes.
 */
export { readXlsx, type OpenedWorkbook, type ReadXlsxOptions } from './read/xlsx';
export { XlsxError } from './read/package';
export { writeXlsx, type WriteXlsxOptions } from './write/xlsx';
