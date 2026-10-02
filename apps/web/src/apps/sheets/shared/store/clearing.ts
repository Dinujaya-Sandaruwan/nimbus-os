import { rangesOverlap, type RangeRef } from '../model/address';
import { DEFAULT_STYLE } from '../model/styles';

import { sheetOf, type Tx } from './tx';

/**
 * Clearing cells' formatting, as Clear Formats does: back to the Normal
 * style, whole rows and columns included, and merged cells the ranges
 * touch unmerged.
 */
export function clearFormats(tx: Tx, sheetId: number, ranges: readonly RangeRef[]): void {
  tx.patchStyle(sheetId, ranges, { ...DEFAULT_STYLE });
  const merges = sheetOf(tx.workbook, sheetId).merges;
  const kept = merges.filter((merge) => !ranges.some((range) => rangesOverlap(merge, range)));
  if (kept.length !== merges.length) tx.setMerges(sheetId, kept);
}

/** Clears cells' contents and formatting, as Clear All does. */
export function clearAll(tx: Tx, sheetId: number, ranges: readonly RangeRef[]): void {
  tx.clearContents(sheetId, ranges);
  clearFormats(tx, sheetId, ranges);
}
