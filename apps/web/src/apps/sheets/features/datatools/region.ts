import { MAX_COLS, MAX_ROWS, sameRange, type RangeRef } from '../../shared/model/address';
import type { Sheet } from '../../shared/model/sheet';

import { anyContent } from './cells';

/**
 * The current region around `range`, as Ctrl+* selects it: grown a row or
 * column at a time while any filled cell touches its edge, corners
 * included, so a blank row and column all round bound it.
 */
export function currentRegion(sheet: Sheet, range: RangeRef): RangeRef {
  const region = { ...range };
  for (let grew = true; grew;) {
    grew = false;
    const left = Math.max(region.left - 1, 0);
    const right = Math.min(region.right + 1, MAX_COLS - 1);
    if (
      region.top > 0 &&
      anyContent(sheet, { ...region, top: region.top - 1, bottom: region.top - 1, left, right })
    ) {
      region.top--;
      grew = true;
    }
    if (
      region.bottom < MAX_ROWS - 1 &&
      anyContent(sheet, { top: region.bottom + 1, bottom: region.bottom + 1, left, right })
    ) {
      region.bottom++;
      grew = true;
    }
    const top = Math.max(region.top - 1, 0);
    const bottom = Math.min(region.bottom + 1, MAX_ROWS - 1);
    if (
      region.left > 0 &&
      anyContent(sheet, { top, bottom, left: region.left - 1, right: region.left - 1 })
    ) {
      region.left--;
      grew = true;
    }
    if (
      region.right < MAX_COLS - 1 &&
      anyContent(sheet, { top, bottom, left: region.right + 1, right: region.right + 1 })
    ) {
      region.right++;
      grew = true;
    }
  }
  return region;
}

/**
 * Where a data tool works from a selection: a single cell grows to its
 * current region, as Excel's Remove Duplicates and Sort do; a range is
 * taken as it is. `expandable` is the region when filled cells touch a
 * selected range, which Excel asks about first ("Expand the selection").
 */
export function toolRange(
  sheet: Sheet,
  selection: RangeRef,
): { range: RangeRef; expandable?: RangeRef } {
  if (selection.top === selection.bottom && selection.left === selection.right)
    return { range: currentRegion(sheet, selection) };
  const region = currentRegion(sheet, selection);
  return sameRange(region, selection)
    ? { range: selection }
    : { range: selection, expandable: region };
}

/** What Excel says when a data tool is started on a range with nothing in it. */
export const EMPTY_RANGE_MESSAGE =
  "This can't be applied to the selected range. Select a single cell in a range and try again.";
