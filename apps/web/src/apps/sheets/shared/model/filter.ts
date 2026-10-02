import type { RangeRef } from './address';
import type { SortState } from './sort';
import type { Color } from './styles';

/**
 * An AutoFilter (Data > Filter, or a table's filter buttons): the range
 * with drop-down buttons on its header row, and what each column is
 * filtered by, as `<autoFilter>` keeps it. Applying it hides the rows that
 * fail; the sheet's `filteredRows` says which hidden rows a filter hid.
 */
export interface AutoFilter {
  /** The header row and the data under it. */
  range: RangeRef;
  /** The columns with a filter or a hidden button, by `col`; others are unfiltered. */
  columns: FilterColumn[];
  /** The sort last chosen from the drop-downs, which marks its column's button. */
  sort?: SortState;
}

/** One column's filter. */
export interface FilterColumn {
  /** The column's place in the range, from 0 (`colId`). */
  col: number;
  criteria?: FilterCriteria;
  /** No drop-down button on this column (a table's, or Advanced Filter's). */
  hiddenButton?: boolean;
}

/** How a column is filtered: one of the drop-down's kinds of filter. */
export type FilterCriteria =
  ValuesFilter | CustomFilter | Top10Filter | DynamicFilter | ColorFilter | IconFilter;

/**
 * The checklist: rows whose cell shows one of `values` (its formatted
 * text, ignoring case), is blank when `blank`, or holds a date inside one
 * of `dates`, show.
 */
export interface ValuesFilter {
  kind: 'values';
  values: string[];
  /** (Blanks) is ticked. */
  blank: boolean;
  /** Ticked branches of the date tree. */
  dates: DateGroup[];
}

/** How far down the date tree a ticked item reaches. */
export type DateGrouping = 'year' | 'month' | 'day' | 'hour' | 'minute' | 'second';

/** A ticked year, month, day (or time) of the checklist's date tree. */
export interface DateGroup {
  grouping: DateGrouping;
  year: number;
  /** 1 to 12. */
  month?: number;
  /** 1 to 31. */
  day?: number;
  hour?: number;
  minute?: number;
  second?: number;
}

export type CustomOperator =
  'equal' | 'notEqual' | 'greaterThan' | 'greaterThanOrEqual' | 'lessThan' | 'lessThanOrEqual';

/**
 * Custom AutoFilter: one or two conditions, both (`and`) or either. Text
 * conditions use wildcards, `?` one character and `*` any run, `~`
 * escaping them: Begins With "ab" is equal "ab*", Does Not Contain is
 * notEqual "*ab*".
 */
export interface CustomFilter {
  kind: 'custom';
  and: boolean;
  conditions: CustomCondition[];
}

export interface CustomCondition {
  operator: CustomOperator;
  /** As typed: a number, a date as text, or text with wildcards. */
  value: string;
}

/** Top 10: the largest (or smallest) `value` items, or `value` percent of them. */
export interface Top10Filter {
  kind: 'top10';
  top: boolean;
  percent: boolean;
  value: number;
  /** The cut-off the filter last worked out, as files keep it. */
  filterValue?: number;
}

/** Filters that work their bounds out when applied: average, and dates relative to today. */
export type DynamicFilterType =
  | 'aboveAverage'
  | 'belowAverage'
  | 'tomorrow'
  | 'today'
  | 'yesterday'
  | 'nextWeek'
  | 'thisWeek'
  | 'lastWeek'
  | 'nextMonth'
  | 'thisMonth'
  | 'lastMonth'
  | 'nextQuarter'
  | 'thisQuarter'
  | 'lastQuarter'
  | 'nextYear'
  | 'thisYear'
  | 'lastYear'
  | 'yearToDate'
  | 'Q1'
  | 'Q2'
  | 'Q3'
  | 'Q4'
  | 'M1'
  | 'M2'
  | 'M3'
  | 'M4'
  | 'M5'
  | 'M6'
  | 'M7'
  | 'M8'
  | 'M9'
  | 'M10'
  | 'M11'
  | 'M12';

export interface DynamicFilter {
  kind: 'dynamic';
  type: DynamicFilterType;
  /** The average, or the first serial date in range, as last worked out. */
  value?: number;
  /** The serial date the range stops short of, as last worked out. */
  maxValue?: number;
}

/** Filter by Color: rows whose cell (or font) is `color` show; null is No Fill or Automatic. */
export interface ColorFilter {
  kind: 'color';
  cellColor: boolean;
  color: Color | null;
}

/** Filter by an icon a conditional format's icon set puts in the cell. */
export interface IconFilter {
  kind: 'icon';
  iconSet: string;
  /** Absent for No Cell Icon. */
  iconId?: number;
}

export function createAutoFilter(range: RangeRef): AutoFilter {
  return { range: { ...range }, columns: [] };
}

/** The filter on column `col` of the range (from 0), if any. */
export function filterColumn(filter: AutoFilter, col: number): FilterColumn | undefined {
  return filter.columns.find((column) => column.col === col);
}

/** Whether any column is filtered, which shows the sheet in filter mode. */
export function isFiltering(filter: AutoFilter): boolean {
  return filter.columns.some((column) => column.criteria !== undefined);
}
