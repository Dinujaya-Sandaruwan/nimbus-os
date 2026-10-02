import { OFFICE_THEME, type OfficeTheme } from '@/components/office/theme';

import { parseA1 } from './address';
import type { PivotCache } from './pivot';
import { createSheet, isValidSheetName, type Sheet } from './sheet';
import type { WorkbookProtection } from './protection';
import { createStyleTable, type StyleTable } from './styles';

/**
 * A workbook as plain data: ordered sheets, defined names, the style table
 * and calculation settings. Cells, sheets and names change through the
 * formula engine (engine/engine.ts), which keeps values and dependencies
 * in step; everything else (sizes, styles, view settings) can be edited
 * directly.
 */
export interface Workbook {
  sheets: Sheet[];
  names: DefinedName[];
  styles: StyleTable;
  calc: CalcSettings;
  /** Dates count from 1904-01-01 (old Mac Excel) rather than 1900-01-00. */
  date1904: boolean;
  /** The id the next sheet added gets. */
  nextSheetId: number;
  /** The id of the sheet that opens in front; the first visible one when it is gone. */
  activeSheet: number;
  /** The colours and fonts theme colours resolve against (Page Layout > Themes). */
  theme: OfficeTheme;
  /** What File > Info shows, kept from the file the workbook was opened from. */
  properties: WorkbookProperties;
  /** Review > Protect Workbook, when it's on. */
  protection?: WorkbookProtection;
  /** The record caches the workbook's PivotTables are built from, shared between them. */
  pivotCaches?: PivotCache[];
}

/** A workbook's document properties, as `docProps/core.xml` and `app.xml` keep them. */
export interface WorkbookProperties {
  title?: string;
  subject?: string;
  creator?: string;
  keywords?: string;
  description?: string;
  lastModifiedBy?: string;
  /** ISO 8601 date and time. */
  created?: string;
  /** ISO 8601 date and time. */
  modified?: string;
  category?: string;
  company?: string;
}

/** File > Options > Formulas > Calculation options. */
export interface CalcSettings {
  /** Automatic, or Manual (recalculate on F9 only). */
  mode: 'auto' | 'manual';
  /** Enable iterative calculation, so circular references settle rather than warn. */
  iterate: boolean;
  /** Maximum Iterations; Excel's default is 100. */
  maxIterations: number;
  /** Maximum Change; Excel's default is 0.001. */
  maxChange: number;
}

/** A name from Formulas > Name Manager, as `TaxRate` for `Sheet1!$B$1`. */
export interface DefinedName {
  name: string;
  /** What it refers to, without the leading `=`: a reference, constant or formula. */
  formula: string;
  /** The sheet id it is local to, or absent for the whole workbook. */
  scope?: number;
  comment?: string;
  hidden?: boolean;
}

export const DEFAULT_CALC: Readonly<CalcSettings> = Object.freeze({
  mode: 'auto',
  iterate: false,
  maxIterations: 100,
  maxChange: 0.001,
});

/** A new workbook with one empty sheet, Sheet1. */
export function createWorkbook(): Workbook {
  return {
    sheets: [createSheet(1, 'Sheet1')],
    names: [],
    styles: createStyleTable(),
    calc: { ...DEFAULT_CALC },
    date1904: false,
    nextSheetId: 2,
    activeSheet: 1,
    theme: OFFICE_THEME,
    properties: {},
  };
}

export function sheetById(workbook: Workbook, id: number): Sheet | undefined {
  return workbook.sheets.find((sheet) => sheet.id === id);
}

/** The sheet called `name`, ignoring case as Excel does. */
export function sheetByName(workbook: Workbook, name: string): Sheet | undefined {
  const key = name.toUpperCase();
  return workbook.sheets.find((sheet) => sheet.name.toUpperCase() === key);
}

/** The next free `SheetN` name, as Insert Sheet picks. */
export function nextSheetName(workbook: Workbook): string {
  for (let n = workbook.sheets.length + 1; ; n++)
    if (!sheetByName(workbook, `Sheet${n}`)) return `Sheet${n}`;
}

/**
 * Adds an empty sheet at `index` (the end by default). Throws on a name
 * Excel would refuse or one already taken. Formulas bind to sheets by name,
 * so add sheets through the engine once one is attached.
 */
export function addSheet(
  workbook: Workbook,
  name = nextSheetName(workbook),
  index?: number,
): Sheet {
  if (!isValidSheetName(name)) throw new Error(`Invalid sheet name: ${name}`);
  if (sheetByName(workbook, name)) throw new Error(`A sheet is already called ${name}`);
  const sheet = createSheet(workbook.nextSheetId++, name);
  workbook.sheets.splice(index ?? workbook.sheets.length, 0, sheet);
  return sheet;
}

/**
 * Whether Excel accepts `name` as a defined name: starts with a letter,
 * underscore or backslash; then letters, digits, underscores, periods,
 * backslashes and question marks; at most 255 characters; and not
 * something that reads as a reference (A1, R1C1, R, C) or a logical.
 */
export function isValidName(name: string): boolean {
  if (!/^[A-Za-z_\\¡-￿][\w.\\?¡-￿]*$/.test(name) || name.length > 255) return false;
  if (/^(R|C)$/i.test(name) || /^(R\d*C\d*|R\d+|C\d+)$/i.test(name)) return false;
  if (/^(TRUE|FALSE)$/i.test(name)) return false;
  return !(/^[A-Za-z]{1,3}\d+$/.test(name) && parseA1(name));
}

/**
 * The name a formula on sheet `sheetId` means by `name`: one local to that
 * sheet wins over a workbook-wide one, as in Excel.
 */
export function findName(
  workbook: Workbook,
  name: string,
  sheetId?: number,
): DefinedName | undefined {
  const key = name.toUpperCase();
  let global: DefinedName | undefined;
  for (const entry of workbook.names) {
    if (entry.name.toUpperCase() !== key) continue;
    if (entry.scope === undefined) global = entry;
    else if (entry.scope === sheetId) return entry;
  }
  return global;
}

/** The name defined in exactly `scope`, a sheet's id or undefined for the workbook, any case. */
export function nameIn(
  workbook: Workbook,
  name: string,
  scope: number | undefined,
): DefinedName | undefined {
  const key = name.toUpperCase();
  return workbook.names.find((entry) => entry.name.toUpperCase() === key && entry.scope === scope);
}
