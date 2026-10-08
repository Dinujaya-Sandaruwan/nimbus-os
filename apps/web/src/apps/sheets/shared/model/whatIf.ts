import { cellName, rangeContains, type CellRef, type RangeRef } from './address';

/**
 * Data > What-If Analysis > Data Table: `{=TABLE(row input, column input)}`
 * over `range`, the result cells, which sit below the table's top row and
 * right of its left column. A one-variable table has one input cell; its
 * values run down the left column (`colInput`) or along the top row
 * (`rowInput`), and its formulas run along the other edge. A two-variable
 * table has both, and its one formula at the top-left corner.
 */
export interface DataTable {
  range: RangeRef;
  /** Row input cell: where the top row's values are put in turn. */
  rowInput?: CellRef;
  /** Column input cell: where the left column's values are put in turn. */
  colInput?: CellRef;
}

/** A changing cell of a scenario and the value it gives that cell, as `.xlsx` keeps it (text). */
export interface ScenarioCell {
  row: number;
  col: number;
  value: string;
}

/** One of Scenario Manager's scenarios: values for up to 32 changing cells. */
export interface Scenario {
  name: string;
  cells: ScenarioCell[];
  comment?: string;
  /** Who added or last edited it. */
  user?: string;
  /** Protection: Prevent changes. */
  locked: boolean;
  /** Protection: Hide (from the list while the sheet is protected). */
  hidden: boolean;
}

/** A sheet's scenarios, as its `<scenarios>` element keeps them. */
export interface ScenarioSet {
  scenarios: Scenario[];
  /** The scenario last shown. */
  current?: number;
  /** The scenario selected in Scenario Manager. */
  show?: number;
  /** The Scenario Summary's result cells, as last entered. */
  resultCells?: RangeRef[];
}

/** Scenario Manager's limit on changing cells. */
export const MAX_CHANGING_CELLS = 32;

/** The data table whose results cover a cell, if any. */
export function dataTableAt(
  tables: readonly DataTable[] | undefined,
  row: number,
  col: number,
): DataTable | undefined {
  return tables?.find(({ range }) => rangeContains(range, row, col));
}

/** Excel's refusal to change a data table's result cells one at a time. */
export const PART_OF_DATA_TABLE = 'Cannot change part of a data table.';

/** What the result cells show in the formula bar: `{=TABLE(B1,A1)}`, an input left blank. */
export function tableFormula(table: DataTable): string {
  const name = (cell?: CellRef) => (cell ? cellName(cell.row, cell.col) : '');
  return `{=TABLE(${name(table.rowInput)},${name(table.colInput)})}`;
}
