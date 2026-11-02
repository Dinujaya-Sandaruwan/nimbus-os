/**
 * How Sheets reads and writes files: Excel workbooks through features/xlsx,
 * delimited text through features/csv. Features that keep parts of a
 * workbook the core format doesn't (page setup, charts, tables) add their
 * XlsxExtension to XLSX_EXTENSIONS.
 */
import { chartsDrawing } from '../features/charts/xlsx/chartsDrawing';
import { picturesDrawing } from '../features/pictures';
import { conditionalFormattingXlsx } from '../features/conditionalFormatting';
import { readCsv, writeCsv } from '../features/csv';
import type { WorkbookFormats } from '../features/file/formats';
import { filterXlsx } from '../features/filter';
import { pageSetupXlsx } from '../features/pageSetup/xlsx/pageSetupXml';
import { pivotXlsx } from '../features/pivot';
import { protectionXlsx } from '../features/protection/xlsx/protectionXml';
import { linksXlsx } from '../features/links';
import { notesXlsx } from '../features/notes';
import { sortXlsx } from '../features/sort';
import { tablesXlsx } from '../features/tables';
import { validationXlsx } from '../features/validation';
import { readXlsx, writeXlsx, XlsxError } from '../features/xlsx';
import { drawingsXlsx } from '../shared/ooxml/drawing';
import type { XlsxExtension } from '../shared/ooxml/extension';

export const XLSX_EXTENSIONS: readonly XlsxExtension[] = [
  conditionalFormattingXlsx,
  validationXlsx,
  sortXlsx,
  linksXlsx,
  notesXlsx,
  filterXlsx,
  tablesXlsx,
  protectionXlsx,
  pivotXlsx,
  pageSetupXlsx,
  drawingsXlsx([chartsDrawing, picturesDrawing]),
];

export const FILE_FORMATS: WorkbookFormats = {
  readXlsx: (bytes) => readXlsx(bytes, { extensions: XLSX_EXTENSIONS }),
  readText: (text, fileName) => readCsv(text, fileName),
  writeXlsx: (workbook) => writeXlsx(workbook, { extensions: XLSX_EXTENSIONS }),
  writeText: (workbook, sheetId, delimiter) => writeCsv(workbook, { sheetId, delimiter }),
  isDamaged: (error) => error instanceof XlsxError,
};
