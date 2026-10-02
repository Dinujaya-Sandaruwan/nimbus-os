import type { CellRef, RangeRef } from './address';
import type { SummaryFunction } from './summary';
import type { CellValue } from './values';

/**
 * PivotTables as a workbook keeps them, after `.xlsx`: a workbook-level
 * cache of the source's records (`pivotCacheDefinition` and
 * `pivotCacheRecords`), and on a sheet each PivotTable's definition
 * (`pivotTableDefinition`): which fields go on rows, columns, filters and
 * values, and how it is laid out. What a PivotTable shows is worked out
 * from these (features/pivot) and written into the sheet's cells.
 */

/** The field number Excel gives the Values pseudo-field in the rows or columns. */
export const VALUES_FIELD = -2;

/** Where a cache's records come from: a range on a sheet, or a table by name. */
export type PivotSource =
  { type: 'range'; sheet: string; range: RangeRef } | { type: 'table'; name: string };

/** The units dates group by, as `.xlsx` names them (ST_GroupBy). */
export type DateGroupBy =
  'seconds' | 'minutes' | 'hours' | 'days' | 'months' | 'quarters' | 'years';

/**
 * Group Field: a field's values put in ranges of numbers (`range`) or by
 * a date unit. Grouping a date field by more than one unit makes a field
 * per extra unit (Years, Quarters), whose `base` is the date field.
 */
export interface PivotFieldGroup {
  /** The cache field whose values are grouped: the field itself, or the date field. */
  base: number;
  by: 'range' | DateGroupBy;
  /** Starting at and Ending at: numbers, or date serials. */
  start: number;
  end: number;
  /** Whether Starting at and Ending at follow the data (their Auto boxes). */
  autoStart: boolean;
  autoEnd: boolean;
  /** By: the width of each number range, or the number of days. */
  interval: number;
}

/** One column of the source, or a field grouped from one. */
export interface PivotCacheField {
  name: string;
  /** The source column's number format, which its items show in. */
  numFmt?: string;
  group?: PivotFieldGroup;
}

/** A PivotTable cache: the source's records as of the last refresh. */
export interface PivotCache {
  /** What `pivotCache` elements and PivotTables call it by. */
  id: number;
  source: PivotSource;
  /** The source's columns first, then any fields grouped from them. */
  fields: PivotCacheField[];
  /** A row per record, a value per source column (grouped fields have none). */
  records: CellValue[][];
  /** Refresh data when opening the file. */
  refreshOnLoad: boolean;
  /** When the cache was last refreshed, ISO 8601. */
  refreshed?: string;
}

/** Show Values As, as `.xlsx` names the choices (ST_ShowDataAs and Excel 2010's additions). */
export type ShowValuesAs =
  | 'normal'
  | 'percentOfTotal'
  | 'percentOfCol'
  | 'percentOfRow'
  | 'percent'
  | 'percentOfParentRow'
  | 'percentOfParentCol'
  | 'percentOfParent'
  | 'difference'
  | 'percentDiff'
  | 'runTotal'
  | 'percentOfRunningTotal'
  | 'rankAscending'
  | 'rankDescending'
  | 'index';

/** Show Values As' Base item: the item before or after, or one item by its value. */
export type PivotBaseItem =
  { type: 'previous' } | { type: 'next' } | { type: 'item'; value: CellValue };

/** A field in the Values area. */
export interface PivotDataField {
  /** The cache field summarized. */
  field: number;
  /** Custom Name, as "Sum of Sales". */
  name: string;
  /** Summarize Values By. */
  fn: SummaryFunction;
  showAs: ShowValuesAs;
  baseField?: number;
  baseItem?: PivotBaseItem;
  /** Number Format; the source's when absent. */
  numFmt?: string;
}

/** Field Settings > Layout & Print's forms. */
export type PivotLayout = 'compact' | 'outline' | 'tabular';

/** How a field in a PivotTable behaves (`pivotField`); one per cache field. */
export interface PivotFieldOptions {
  /** Custom Name, shown on the field's button and header. */
  name?: string;
  /** Subtotals: Automatic, None, or Custom functions. */
  subtotals: 'automatic' | 'none' | SummaryFunction[];
  layout: PivotLayout;
  /** Display subtotals at the top of each group, in compact and outline form. */
  subtotalTop: boolean;
  /** Repeat item labels, in outline and tabular form. */
  repeatLabels: boolean;
  /** Insert blank line after each item. */
  blankRow: boolean;
  /** Show items with no data. */
  showEmpty: boolean;
  sort: 'manual' | 'ascending' | 'descending';
  /** Sort by a value field's totals (its index in `data`) instead of the labels. */
  sortBy?: number;
  /** Items unchecked in the field's filter, by value. */
  hidden: CellValue[];
  /** Items collapsed with their − button, by value. */
  collapsed: CellValue[];
  /** As a filter field with one item chosen: that item. Absent shows (All). */
  pageItem?: CellValue;
  /** As a filter field, Select Multiple Items: the choice is made with `hidden`. */
  multipleItems: boolean;
}

/** Label, value and date filters on a row or column field (`.xlsx`'s ST_PivotFilterType). */
export type PivotFilterType =
  | 'captionEqual'
  | 'captionNotEqual'
  | 'captionBeginsWith'
  | 'captionNotBeginsWith'
  | 'captionEndsWith'
  | 'captionNotEndsWith'
  | 'captionContains'
  | 'captionNotContains'
  | 'captionGreaterThan'
  | 'captionGreaterThanOrEqual'
  | 'captionLessThan'
  | 'captionLessThanOrEqual'
  | 'captionBetween'
  | 'captionNotBetween'
  | 'valueEqual'
  | 'valueNotEqual'
  | 'valueGreaterThan'
  | 'valueGreaterThanOrEqual'
  | 'valueLessThan'
  | 'valueLessThanOrEqual'
  | 'valueBetween'
  | 'valueNotBetween'
  | 'count'
  | 'percent'
  | 'sum';

export interface PivotFilter {
  field: number;
  type: PivotFilterType;
  value1: string | number;
  value2?: string | number;
  /** For value filters and Top 10: the value field (index in `data`) it tests. */
  dataField?: number;
  /** Top 10: Top rather than Bottom. */
  top?: boolean;
}

/** PivotTable Styles and PivotTable Style Options on the Design tab. */
export interface PivotStyleInfo {
  /** As `PivotStyleLight16`; '' for None. */
  name: string;
  rowHeaders: boolean;
  colHeaders: boolean;
  rowStripes: boolean;
  colStripes: boolean;
  lastColumn: boolean;
}

/** PivotTable Options, the essentials. */
export interface PivotTableOptions {
  /** Display field captions and filter drop-downs. */
  showHeaders: boolean;
  /** Show expand/collapse buttons. */
  showDrill: boolean;
  /** Merge and center cells with labels. */
  mergeLabels: boolean;
  /** When in compact form indent row labels: characters. */
  indent: number;
  /** For error values show (when set). */
  errorText?: string;
  /** For empty cells show (when set). */
  emptyText?: string;
  /** Autofit column widths on update. */
  autoFit: boolean;
  /** Preserve cell formatting on update. */
  preserveFormatting: boolean;
  /** Allow multiple filters per field. */
  multipleFilters: boolean;
  /** Display fields in report filter area: Down, Then Over (false) or Over, Then Down. */
  pageOverThenDown: boolean;
  /** Report filter fields per column (or row); 0 for no limit. */
  pageWrap: number;
  /** The captions compact form shows over the row and column labels. */
  rowHeaderCaption: string;
  colHeaderCaption: string;
  /** What the Values pseudo-field is called. */
  dataCaption: string;
  /** The Grand Total rows' and columns' caption. */
  grandTotalCaption: string;
}

/** A PivotTable on a sheet. */
export interface PivotTable {
  /** As "PivotTable1": unique on its sheet. */
  name: string;
  cacheId: number;
  /** The table's top-left cell; filter fields sit above it. */
  location: CellRef;
  /** Field numbers in each area, outermost first; VALUES_FIELD places the Values. */
  rows: number[];
  cols: number[];
  pages: number[];
  data: PivotDataField[];
  /** One per cache field. */
  fields: PivotFieldOptions[];
  filters: PivotFilter[];
  /** Grand Totals for rows: the column at the right totalling each row. */
  rowGrandTotals: boolean;
  /** Grand Totals for columns: the row at the bottom totalling each column. */
  colGrandTotals: boolean;
  options: PivotTableOptions;
  style: PivotStyleInfo;
}

/** A field as a new PivotTable sets it up: compact form, automatic subtotals at the top. */
export function createPivotField(layout: PivotLayout = 'compact'): PivotFieldOptions {
  return {
    subtotals: 'automatic',
    layout,
    subtotalTop: true,
    repeatLabels: false,
    blankRow: false,
    showEmpty: false,
    sort: 'ascending',
    hidden: [],
    collapsed: [],
    multipleItems: false,
  };
}

export const DEFAULT_PIVOT_OPTIONS: Readonly<PivotTableOptions> = Object.freeze({
  showHeaders: true,
  showDrill: true,
  mergeLabels: false,
  indent: 1,
  autoFit: true,
  preserveFormatting: true,
  multipleFilters: false,
  pageOverThenDown: false,
  pageWrap: 0,
  rowHeaderCaption: 'Row Labels',
  colHeaderCaption: 'Column Labels',
  dataCaption: 'Values',
  grandTotalCaption: 'Grand Total',
});

export const DEFAULT_PIVOT_STYLE: Readonly<PivotStyleInfo> = Object.freeze({
  name: 'PivotStyleLight16',
  rowHeaders: true,
  colHeaders: true,
  rowStripes: false,
  colStripes: false,
  lastColumn: true,
});

/** An empty PivotTable over a cache with `fieldCount` fields, as Insert > PivotTable makes it. */
export function createPivotTable(
  name: string,
  cacheId: number,
  location: CellRef,
  fieldCount: number,
): PivotTable {
  return {
    name,
    cacheId,
    location: { ...location },
    rows: [],
    cols: [],
    pages: [],
    data: [],
    fields: Array.from({ length: fieldCount }, () => createPivotField()),
    filters: [],
    rowGrandTotals: true,
    colGrandTotals: true,
    options: { ...DEFAULT_PIVOT_OPTIONS },
    style: { ...DEFAULT_PIVOT_STYLE },
  };
}
