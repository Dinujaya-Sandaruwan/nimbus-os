import type { RangeRef } from './address';
import type { Color } from './styles';

/**
 * A sort as Excel remembers it (`<sortState>`): the range last sorted and
 * the levels of Data > Sort it was sorted by, so the Sort dialog opens on
 * them again and Reapply can repeat it. A sheet keeps one; an AutoFilter
 * and a table keep their own.
 */
export interface SortState {
  /** The cells sorted, without the header row (or column, sorting left to right). */
  range: RangeRef;
  /** Options > Orientation: Sort left to right, moving columns rather than rows. */
  byColumns: boolean;
  /** Options > Case sensitive. */
  caseSensitive: boolean;
  /** The levels, Sort by first, then each Then by. Excel allows 64. */
  conditions: SortCondition[];
}

/** What a level sorts on: Sort On in the Sort dialog. */
export type SortOn = 'value' | 'cellColor' | 'fontColor' | 'icon';

/** One level of a sort: Column (or Row), Sort On and Order. */
export interface SortCondition {
  /** The key column (or row) within the range, as a range one column wide. */
  ref: RangeRef;
  /**
   * Z to A, Largest to Smallest, Newest to Oldest; for a colour or icon,
   * On Bottom; for a custom list, the list backwards.
   */
  descending: boolean;
  sortBy: SortOn;
  /** For cellColor and fontColor: the colour put on top (or bottom); null is No Cell Color or Automatic. */
  color?: Color | null;
  /** Order > Custom List: the list's entries, in order. */
  customList?: string[];
  /** For icon: the icon set (as `3Arrows`) and the icon's place in it, from 0. */
  iconSet?: string;
  iconId?: number;
}

/** Excel's limit on Sort levels. */
export const MAX_SORT_LEVELS = 64;

export function createSortState(range: RangeRef, conditions: SortCondition[] = []): SortState {
  return { range: { ...range }, byColumns: false, caseSensitive: false, conditions };
}

/** A level sorting a key column (or row) by value, A to Z. */
export function valueCondition(ref: RangeRef, descending = false): SortCondition {
  return { ref: { ...ref }, descending, sortBy: 'value' };
}
