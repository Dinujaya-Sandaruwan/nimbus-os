import { rangeContains, type RangeRef } from './address';
import type { AutoFilter } from './filter';
import type { Sheet } from './sheet';
import type { SortState } from './sort';

/**
 * An Excel table (Insert > Table, Format as Table; a ListObject): a range
 * with a name, a header row naming its columns, an optional total row, a
 * table style, and its own filter buttons. Formulas reach it by name with
 * structured references, as `Table1[Sales]` or `[@Sales]`.
 */
export interface Table {
  /** Unique in the workbook (the table part's `id`). */
  id: number;
  /** Unique in the workbook among tables and defined names, ignoring case. */
  name: string;
  /** The whole table: header row, data and total row. */
  range: RangeRef;
  /** Header Row: the first row of `range` holds the column names. */
  headerRow: boolean;
  /** Total Row: the last row of `range` totals the columns. */
  totalsRow: boolean;
  /** One per column of `range`, left to right. */
  columns: TableColumn[];
  style: TableStyleOptions;
  /** The filter buttons, when shown (Filter Button); its range is the header row and data. */
  autoFilter?: AutoFilter;
  /** The sort last chosen for the table. */
  sort?: SortState;
  /** Alt Text's description. */
  comment?: string;
}

/** What the total row shows under a column, as its drop-down offers. */
export type TotalsFunction =
  'sum' | 'min' | 'max' | 'average' | 'count' | 'countNums' | 'stdDev' | 'var' | 'custom';

export interface TableColumn {
  /** Unique in the table (the column's `id` in the file). */
  id: number;
  /** The header text; unique in the table, ignoring case. */
  name: string;
  /** The total row's function; absent for None. */
  totalsFunction?: TotalsFunction;
  /** Text the total row shows instead of a function, as "Total" under the first column. */
  totalsLabel?: string;
  /** For `custom`: the formula, without `=`. */
  totalsFormula?: string;
  /** A calculated column's formula, without `=`, which new rows take. */
  formula?: string;
}

/** Table Design > Table Style Options, and the style the gallery chose. */
export interface TableStyleOptions {
  /** A built-in style as `TableStyleMedium2`, or null for None. */
  name: string | null;
  bandedRows: boolean;
  bandedColumns: boolean;
  firstColumn: boolean;
  lastColumn: boolean;
}

/** The style Insert > Table and Ctrl+T give a new table. */
export const DEFAULT_TABLE_STYLE: Readonly<TableStyleOptions> = Object.freeze({
  name: 'TableStyleMedium2',
  bandedRows: true,
  bandedColumns: false,
  firstColumn: false,
  lastColumn: false,
});

/** The data rows of a table: its range less the header and total rows; undefined when there are none. */
export function tableDataRange(table: Table): RangeRef | undefined {
  const top = table.range.top + (table.headerRow ? 1 : 0);
  const bottom = table.range.bottom - (table.totalsRow ? 1 : 0);
  return top > bottom ? undefined : { ...table.range, top, bottom };
}

/** The table on a sheet that covers a cell. */
export function tableAt(
  tables: readonly Table[] | undefined,
  row: number,
  col: number,
): Table | undefined {
  return tables?.find(({ range }) => rangeContains(range, row, col));
}

/** The column named `name` (ignoring case), and its place from 0. */
export function tableColumnIndex(table: Table, name: string): number {
  const key = name.toUpperCase();
  return table.columns.findIndex((column) => column.name.toUpperCase() === key);
}

/** The table named `name` (ignoring case) on any of `sheets`, with its sheet. */
export function findTable(
  sheets: readonly Sheet[],
  name: string,
): { sheet: Sheet; table: Table } | undefined {
  const key = name.toUpperCase();
  for (const sheet of sheets) {
    const table = sheet.tables?.find((entry) => entry.name.toUpperCase() === key);
    if (table) return { sheet, table };
  }
  return undefined;
}
