import { columnName, rangeToA1, type RangeRef } from '../../../shared/model/address';
import { getCell, getValue } from '../../../shared/model/cells';
import type { Sheet } from '../../../shared/model/sheet';
import { isCellError, type CellValue } from '../../../shared/model/values';

/**
 * Data > Subtotal: a total row after (or before) each run of equal values
 * in one column, a grand total for the list, and the outline that groups
 * them; and Remove All, which takes them out again.
 */

export type SubtotalFunction =
  | 'sum'
  | 'count'
  | 'average'
  | 'max'
  | 'min'
  | 'product'
  | 'countNums'
  | 'stdDev'
  | 'stdDevp'
  | 'var'
  | 'varp';

/** Use function: the list's names, SUBTOTAL's number and the word the total rows carry. */
export const SUBTOTAL_FUNCTIONS: readonly {
  id: SubtotalFunction;
  label: string;
  number: number;
  word: string;
}[] = [
  { id: 'sum', label: 'Sum', number: 9, word: 'Total' },
  { id: 'count', label: 'Count', number: 3, word: 'Count' },
  { id: 'average', label: 'Average', number: 1, word: 'Average' },
  { id: 'max', label: 'Max', number: 4, word: 'Max' },
  { id: 'min', label: 'Min', number: 5, word: 'Min' },
  { id: 'product', label: 'Product', number: 6, word: 'Product' },
  { id: 'countNums', label: 'Count Numbers', number: 2, word: 'Count' },
  { id: 'stdDev', label: 'StdDev', number: 7, word: 'StdDev' },
  { id: 'stdDevp', label: 'StdDevp', number: 8, word: 'StdDevp' },
  { id: 'var', label: 'Var', number: 10, word: 'Var' },
  { id: 'varp', label: 'Varp', number: 11, word: 'Varp' },
];

export interface SubtotalOptions {
  /** At each change in: the column, as a sheet column index. */
  groupBy: number;
  fn: SubtotalFunction;
  /** Add subtotal to: sheet column indexes. */
  columns: number[];
  /** Summary below data (Excel's default) or above it. */
  summaryBelow: boolean;
  /** Page break between groups. */
  pageBreaks: boolean;
}

export interface SubtotalCell {
  col: number;
  /** A formula without its `=`, or a label. */
  formula?: string;
  value?: string;
  /** Excel bolds the labels of the rows it adds. */
  bold: boolean;
}

/** A row Subtotal adds, before original row `before`, holding `cells` written for the sheet after the inserts. */
export interface SubtotalInsert {
  before: number;
  cells: SubtotalCell[];
}

export interface SubtotalPlan {
  /** In order; the k-th insert lands at row `before + k`. */
  inserts: SubtotalInsert[];
  /** Row outline levels in the sheet after the inserts. */
  levels: Map<number, number>;
  /** Rows (after the inserts) a page break goes below, with Page break between groups. */
  pageBreaks: number[];
}

/** The names Add subtotal to and At each change in list: the header's text, or "Column X". */
export function columnLabels(sheet: Sheet, range: RangeRef): { col: number; label: string }[] {
  const labels: { col: number; label: string }[] = [];
  for (let col = range.left; col <= range.right; col++) {
    const value = getValue(sheet, range.top, col);
    const text = value === null || isCellError(value) ? '' : String(value).trim();
    labels.push({ col, label: text || `Column ${columnName(col)}` });
  }
  return labels;
}

const groupKey = (value: CellValue) =>
  value === null ? '' : isCellError(value) ? value.error : String(value).toLowerCase();

const labelText = (value: CellValue) =>
  value === null ? '' : isCellError(value) ? value.error : String(value);

/**
 * What Subtotal does to the list in `range` (its first row the header):
 * the rows to insert and the outline. Data rows sit at level 2, totals at
 * level 1 and the grand total at 0, as Excel leaves them.
 */
export function subtotalPlan(
  sheet: Sheet,
  range: RangeRef,
  options: SubtotalOptions,
): SubtotalPlan {
  const spec = SUBTOTAL_FUNCTIONS.find((item) => item.id === options.fn) ?? SUBTOTAL_FUNCTIONS[0];
  const number = spec?.number ?? 9;
  const word = spec?.word ?? 'Total';
  const first = range.top + 1;
  const runs: { start: number; end: number; value: CellValue }[] = [];
  for (let row = first; row <= range.bottom; row++) {
    const value = getValue(sheet, row, options.groupBy);
    const last = runs.at(-1);
    if (last && groupKey(last.value) === groupKey(value)) last.end = row;
    else runs.push({ start: row, end: row, value });
  }

  const below = options.summaryBelow;
  const inserts: SubtotalInsert[] = [];
  const levels = new Map<number, number>();
  const pageBreaks: number[] = [];
  // Where an original row lands once the inserts before it are in.
  let shift = 0;
  const totalRow = (label: string, from: number, to: number): SubtotalCell[] => [
    { col: options.groupBy, value: label, bold: true },
    ...options.columns
      .filter((col) => col !== options.groupBy)
      .map((col) => ({
        col,
        formula: `SUBTOTAL(${String(number)},${rangeToA1({ top: from, bottom: to, left: col, right: col })})`,
        bold: false,
      })),
  ];

  // Above the data, the grand total comes first, under the header.
  const grandAt = below ? undefined : first;
  if (grandAt !== undefined) {
    const lastRow = range.bottom + runs.length + 1;
    inserts.push({ before: first, cells: totalRow(`Grand ${word}`, first + 1, lastRow) });
    shift++;
  }
  for (const run of runs) {
    const start = run.start + shift + (below ? 0 : 1);
    const end = run.end + shift + (below ? 0 : 1);
    const label = `${labelText(run.value)} ${word}`;
    if (below) {
      inserts.push({ before: run.end + 1, cells: totalRow(label, start, end) });
      levels.set(end + 1, 1);
    } else {
      inserts.push({ before: run.start, cells: totalRow(label, start, end) });
      levels.set(start - 1, 1);
    }
    for (let row = start; row <= end; row++) levels.set(row, 2);
    shift++;
    if (options.pageBreaks) pageBreaks.push(below ? end + 1 : end);
  }
  if (below) {
    const lastRow = range.bottom + shift;
    inserts.push({
      before: range.bottom + 1,
      cells: totalRow(`Grand ${word}`, first, lastRow),
    });
  }
  if (options.pageBreaks) pageBreaks.pop();
  return { inserts, levels, pageBreaks };
}

/** Remove All: the rows in the list holding a SUBTOTAL formula, bottom first, to delete. */
export function subtotalRows(sheet: Sheet, range: RangeRef): number[] {
  const rows: number[] = [];
  for (let row = range.bottom; row > range.top; row--) {
    for (let col = range.left; col <= range.right; col++) {
      if (/(^|[^\w.])SUBTOTAL\(/i.test(getCell(sheet, row, col)?.formula ?? '')) {
        rows.push(row);
        break;
      }
    }
  }
  return rows;
}
