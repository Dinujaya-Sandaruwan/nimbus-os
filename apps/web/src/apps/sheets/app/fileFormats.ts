/**
 * How Sheets reads and writes files: Excel workbooks through features/xlsx,
 * delimited text through features/csv. Features that keep parts of a
 * workbook the core format doesn't (page setup, charts, tables) add their
 * XlsxExtension to XLSX_EXTENSIONS.
 */
import { readCsv, writeCsv } from '../features/csv';
import type { WorkbookFormats } from '../features/file/formats';
import { readXlsx, writeXlsx, XlsxError } from '../features/xlsx';
import type { XlsxExtension } from '../shared/ooxml/extension';

export const XLSX_EXTENSIONS: readonly XlsxExtension[] = [];

export const FILE_FORMATS: WorkbookFormats = {
  readXlsx: (bytes) => readXlsx(bytes, { extensions: XLSX_EXTENSIONS }),
  readText: (text, fileName) => readCsv(text, fileName),
  writeXlsx: (workbook) => writeXlsx(workbook, { extensions: XLSX_EXTENSIONS }),
  writeText: (workbook, sheetId, delimiter) => writeCsv(workbook, { sheetId, delimiter }),
  isDamaged: (error) => error instanceof XlsxError,
};
