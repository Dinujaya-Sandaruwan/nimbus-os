/**
 * Excel workbooks in and out of `.xlsx` files (and `.xlsm` and `.xltx` on
 * reading). The file commands call these; nothing here touches the UI.
 */
export { readXlsx, type OpenedWorkbook } from './read/xlsx';
export { XlsxError } from './read/package';
