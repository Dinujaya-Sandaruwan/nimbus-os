import { MAX_COLS, MAX_ROWS, rangeContains, type CellRef, type RangeRef } from './address';
import type { Cell } from './cells';
import type { CfRule } from './conditionalFormat';
import type { Chart } from './charts';
import type { SheetPicture } from './pictures';
import type { CommentThread } from './comment';
import type { AutoFilter } from './filter';
import type { Hyperlink } from './hyperlink';
import type { Note } from './note';
import type { PivotTable } from './pivot';
import type { SheetPageSetup } from './pageSetup';
import type { SortState } from './sort';
import type { SparklineGroup } from './sparklines';
import type { Color } from './styles';
import type { Table } from './table';
import type { Outline } from './outline';
import type { ProtectedRange, SheetProtection } from './protection';
import type { DataValidation } from './validation';
import type { DataTable, ScenarioSet } from './whatIf';

/**
 * A worksheet: 1,048,576 rows by 16,384 columns, of which only the cells
 * holding something are stored. Sizes are in CSS pixels at 100% zoom;
 * convert with the helpers below when reading or writing `.xlsx`, which
 * keeps widths in characters and heights in points.
 */
export interface Sheet {
  /** Stable for the workbook's life, never reused, and what formulas are bound to. */
  readonly id: number;
  name: string;
  /** Cells by row, then column. A row's map is absent when it holds no cells. */
  cells: Map<number, Map<number, Cell>>;
  /** Column widths that differ from `defaultColWidth`, in pixels. */
  colWidths: Map<number, number>;
  /** Row heights that differ from `defaultRowHeight`, in pixels. */
  rowHeights: Map<number, number>;
  defaultColWidth: number;
  defaultRowHeight: number;
  hiddenRows: Set<number>;
  hiddenCols: Set<number>;
  /** Style ids given to whole columns and rows, used by cells that have none. */
  colStyles: Map<number, number>;
  rowStyles: Map<number, number>;
  /** Merged areas; the top-left cell of each holds the content. */
  merges: RangeRef[];
  tabColor: Color | null;
  /** Manual page breaks: each row and column that starts a new printed page. */
  pageBreaks?: { rows: number[]; cols: number[] };
  /** How the sheet prints (Page Layout, Page Setup); Excel's defaults when absent. */
  pageSetup?: SheetPageSetup;
  visibility: 'visible' | 'hidden' | 'veryHidden';
  /**
   * Rows above and columns left of the split stay put when scrolling.
   * `top` and `left` are the first row and column the frozen panes show,
   * when the sheet was scrolled as they were frozen; 0 when absent.
   */
  freeze: { rows: number; cols: number; top?: number; left?: number } | null;
  /** Percent, 10 to 400. */
  zoom: number;
  showGridlines: boolean;
  /** The selection the sheet was left with: the ranges selected and the active cell among them. */
  selection: SheetSelection;
  /** The last sort of a range outside a table or AutoFilter (Data > Sort). */
  sortState?: SortState;
  /** The sheet's AutoFilter (Data > Filter); tables keep their own. */
  autoFilter?: AutoFilter;
  /**
   * Rows a filter hid (an AutoFilter, a table's or Advanced Filter), all
   * also in `hiddenRows`; SUBTOTAL tells them from rows hidden by hand.
   */
  filteredRows?: Set<number>;
  /** The Excel tables on the sheet. */
  tables?: Table[];
  /** Home > Conditional Formatting's rules, in priority order: the first wins. */
  conditionalFormats?: CfRule[];
  /** Data > Data Validation's rules; a cell takes the first rule covering it. */
  validations?: DataValidation[];
  /** Grouped rows and columns, when any are. */
  outline?: Outline;
  /** Review > Protect Sheet, when it's on. */
  protection?: SheetProtection;
  /** Review > Allow Edit Ranges: cells that may change while the sheet is protected. */
  protectedRanges?: ProtectedRange[];
  /** The PivotTables on the sheet (Insert > PivotTable). */
  pivotTables?: PivotTable[];
  /** What-If Analysis: Scenario Manager's scenarios. */
  scenarios?: ScenarioSet;
  /** What-If Analysis: the sheet's data tables. */
  dataTables?: DataTable[];
  /** Charts floating over the sheet (Insert > Charts), in drawing order. */
  charts?: Chart[];
  /** Pictures floating over the sheet (Insert > Pictures), in drawing order, over the charts. */
  pictures?: SheetPicture[];
  /** Insert > Link's links, later ones over earlier where they overlap. */
  hyperlinks?: Hyperlink[];
  /** Review > Notes' notes, one a cell at most. */
  notes?: Note[];
  /** Review > Comments' threads, one a cell at most, and never on a cell with a note. */
  comments?: CommentThread[];
  /** Sparklines drawn in cells (Insert > Sparklines), by group. */
  sparklineGroups?: SparklineGroup[];
  /** View > Headings: false hides the row numbers and column letters. */
  showHeadings?: boolean;
  /** Show Formulas: cells show their formulas rather than their results. */
  showFormulas?: boolean;
  /** View > Workbook Views: how the sheet is drawn; Normal when absent. */
  view?: SheetViewMode;
  /** View > Split: the window split into panes that scroll apart; never with `freeze`. */
  split?: SheetSplit | null;
}

/**
 * A split window. `x` and `y` are where the split bars sit, in pixels from
 * the cells' top left (0 for no bar); `left` and `top` are where the left
 * and top panes are scrolled to, in sheet pixels at the zoom.
 */
export interface SheetSplit {
  x: number;
  y: number;
  left: number;
  top: number;
}

/** Excel's workbook views: the grid, page breaks over it, or pages as printed. */
export type SheetViewMode = 'normal' | 'pageBreakPreview' | 'pageLayout';

export interface SheetSelection {
  active: CellRef;
  ranges: RangeRef[];
}

/** Excel's default column width, 8.43 characters of Calibri 11. */
export const DEFAULT_COL_WIDTH = 64;
/** Excel's default row height, 15 points. */
export const DEFAULT_ROW_HEIGHT = 20;
/** Calibri 11's widest digit, which Excel measures column widths in. */
const DIGIT_WIDTH = 7;
/** Excel's limits: 255 characters wide, 409 points high. */
export const MAX_COL_WIDTH = 255 * DIGIT_WIDTH + 5;
export const MAX_ROW_HEIGHT = Math.round((409 * 96) / 72);

export function createSheet(id: number, name: string): Sheet {
  return {
    id,
    name,
    cells: new Map(),
    colWidths: new Map(),
    rowHeights: new Map(),
    defaultColWidth: DEFAULT_COL_WIDTH,
    defaultRowHeight: DEFAULT_ROW_HEIGHT,
    hiddenRows: new Set(),
    hiddenCols: new Set(),
    colStyles: new Map(),
    rowStyles: new Map(),
    merges: [],
    tabColor: null,
    visibility: 'visible',
    freeze: null,
    zoom: 100,
    showGridlines: true,
    selection: { active: { row: 0, col: 0 }, ranges: [{ top: 0, left: 0, bottom: 0, right: 0 }] },
  };
}

/** A column's width in pixels as drawn: 0 when hidden. */
export function columnWidth(sheet: Sheet, col: number): number {
  if (sheet.hiddenCols.has(col)) return 0;
  return sheet.colWidths.get(col) ?? sheet.defaultColWidth;
}

/** A row's height in pixels as drawn: 0 when hidden. */
export function rowHeight(sheet: Sheet, row: number): number {
  if (sheet.hiddenRows.has(row)) return 0;
  return sheet.rowHeights.get(row) ?? sheet.defaultRowHeight;
}

/** Pixels for a width in characters, as `.xlsx` stores it (8.43 is 64). */
export function charsToPx(chars: number): number {
  return Math.trunc(chars * DIGIT_WIDTH + 5);
}

/** Characters for a width in pixels, to two places, as Format > Column Width shows. */
export function pxToChars(px: number): number {
  return Math.max(0, Math.round(((px - 5) / DIGIT_WIDTH) * 100) / 100);
}

export function pointsToPx(points: number): number {
  return Math.round((points * 96) / 72);
}

export function pxToPoints(px: number): number {
  return Math.round(((px * 72) / 96) * 100) / 100;
}

/** The merged area covering a cell, if any. */
export function mergeAt(sheet: Sheet, row: number, col: number): RangeRef | undefined {
  return sheet.merges.find((merge) => rangeContains(merge, row, col));
}

/** The whole sheet as a range. */
export const SHEET_RANGE: Readonly<RangeRef> = Object.freeze({
  top: 0,
  left: 0,
  bottom: MAX_ROWS - 1,
  right: MAX_COLS - 1,
});

const BAD_SHEET_CHARS = /[:\\/?*[\]]/;

/**
 * Whether Excel accepts `name` for a sheet: 1 to 31 characters, none of
 * `: \ / ? * [ ]`, not starting or ending with an apostrophe, and not
 * "History", which Excel keeps for itself.
 */
export function isValidSheetName(name: string): boolean {
  return (
    name.length > 0 &&
    name.length <= 31 &&
    !BAD_SHEET_CHARS.test(name) &&
    !name.startsWith("'") &&
    !name.endsWith("'") &&
    name.toLowerCase() !== 'history'
  );
}
