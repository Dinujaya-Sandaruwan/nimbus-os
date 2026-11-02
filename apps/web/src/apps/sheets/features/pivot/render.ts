import type { CellRef, RangeRef } from '../../shared/model/address';
import type { SummaryFunction } from '../../shared/model/summary';
import type { CellValue } from '../../shared/model/values';

/** One field's item on a value cell's row or column: what GETPIVOTDATA and drill-through match. */
export interface PivotPathItem {
  field: number;
  value: CellValue;
}

/** What a PivotTable cell is. */
export type PivotCellKind =
  /** A filter field's name, and its choice: "(All)", an item or "(Multiple Items)". */
  | 'pageField'
  | 'pageItem'
  /** "Row Labels", "Column Labels", a field's name, or the value field's name in the corner. */
  | 'caption'
  /** A row or column item, subtotal or grand total label. */
  | 'rowLabel'
  | 'colLabel'
  | 'value';

/** A rendered PivotTable cell, placed on the sheet. */
export interface PivotCell {
  row: number;
  col: number;
  value: CellValue;
  kind: PivotCellKind;
  numFmt?: string;
  /** Compact form's indent, in characters. */
  indent?: number;
  /** The − (collapse) or + (expand) button on an item with items under it. */
  button?: 'collapse' | 'expand';
  /** The field drop-down on a caption or page field, filtering and sorting that field. */
  dropdown?: { axis: 'rows' | 'cols' | 'pages'; field: number };
  /** On labels: the field and item (collapse, expand, filter, Field Settings). */
  field?: number;
  item?: CellValue;
  /** A subtotal or grand total label or value. */
  total?: 'sub' | 'grand';
  /** On values: the row and column items, the value field and any custom subtotal function. */
  rowPath?: PivotPathItem[];
  colPath?: PivotPathItem[];
  data?: number;
  fn?: SummaryFunction;
  /** On values: whether the row or the column is a subtotal or grand total. */
  rowTotal?: 'sub' | 'grand';
  colTotal?: 'sub' | 'grand';
}

/** What a sheet row of the body holds, for styles. */
export interface PivotLineInfo {
  row: number;
  kind: 'header' | 'item' | 'subtotal' | 'grand' | 'blank';
  /** The row field's level (0 outermost) for items and subtotals. */
  level: number;
}

/** What a sheet column of the body holds, for styles. */
export interface PivotColumnInfo {
  col: number;
  kind: 'label' | 'item' | 'subtotal' | 'grand';
  level: number;
}

/** A PivotTable worked out as cells. */
export interface PivotRender {
  /** Where the table starts: its location, moved down when filter fields need the room. */
  location: CellRef;
  /** The table without its filter fields: what `.xlsx`'s location ref is. */
  range: RangeRef;
  /** The filter fields' area, when there are any. */
  pageRange?: RangeRef;
  /** Header rows above the first data row, and row label columns left of the first data column. */
  headerRows: number;
  labelCols: number;
  cells: PivotCell[];
  lines: PivotLineInfo[];
  columns: PivotColumnInfo[];
  /** No fields chosen yet: Excel shows its "choose fields" placeholder. */
  empty: boolean;
}
