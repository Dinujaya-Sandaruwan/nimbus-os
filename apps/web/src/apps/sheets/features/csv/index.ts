/**
 * Comma and tab separated files in and out of a workbook. The file
 * commands call these; nothing here touches the UI.
 *
 * - `readCsv(text, fileName, options?)` returns `{ workbook, recalculate }`
 *   with one sheet named after the file; when `recalculate` is set, call
 *   `engine.calculateFull()` once an Engine has the workbook.
 * - `writeCsv(workbook, options?)` returns one sheet's text, BOM first.
 */
export { readCsv, sheetNameFor, type OpenedCsv, type ReadCsvOptions } from './read';
export { writeCsv, type WriteCsvOptions } from './write';
