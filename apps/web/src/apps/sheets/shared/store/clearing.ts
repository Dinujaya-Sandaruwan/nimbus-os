import { rangesOverlap, type RangeRef } from '../model/address';
import { withoutComments } from '../model/comment';
import { withoutLinks } from '../model/hyperlink';
import { withoutNotes } from '../model/note';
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

/** Clears cells' contents, formatting, links, notes and comments, as Clear All does. */
export function clearAll(tx: Tx, sheetId: number, ranges: readonly RangeRef[]): void {
  tx.clearContents(sheetId, ranges);
  clearFormats(tx, sheetId, ranges);
  clearLinks(tx, sheetId, ranges);
  clearNotes(tx, sheetId, ranges);
  clearComments(tx, sheetId, ranges);
}

/** Takes links off cells, leaving their contents and formatting. */
export function clearLinks(tx: Tx, sheetId: number, ranges: readonly RangeRef[]): void {
  const links = sheetOf(tx.workbook, sheetId).hyperlinks;
  if (!links) return;
  const kept = withoutLinks(links, ranges);
  if (kept !== links) tx.updateSheet(sheetId, { hyperlinks: kept });
}

/** Takes notes off cells, as Clear Comments and Notes does. */
export function clearNotes(tx: Tx, sheetId: number, ranges: readonly RangeRef[]): void {
  const notes = sheetOf(tx.workbook, sheetId).notes;
  if (!notes) return;
  const kept = withoutNotes(notes, ranges);
  if (kept !== notes) tx.updateSheet(sheetId, { notes: kept });
}

/** Takes comment threads off cells, as Clear Comments and Notes does. */
export function clearComments(tx: Tx, sheetId: number, ranges: readonly RangeRef[]): void {
  const threads = sheetOf(tx.workbook, sheetId).comments;
  if (!threads) return;
  const kept = withoutComments(threads, ranges);
  if (kept !== threads) tx.updateSheet(sheetId, { comments: kept });
}
