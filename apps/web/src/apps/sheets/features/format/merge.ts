import { rangesOverlap, rangeSize, type RangeRef } from '../../shared/model/address';
import { forEachCellIn, hasContent } from '../../shared/model/cells';
import { mergeAt, type Sheet } from '../../shared/model/sheet';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

/** Merge & Center's menu. */
export type MergeKind = 'center' | 'across' | 'cells' | 'unmerge';

export const MERGE_KINDS: readonly [kind: MergeKind, label: string][] = [
  ['center', 'Merge & Center'],
  ['across', 'Merge Across'],
  ['cells', 'Merge Cells'],
  ['unmerge', 'Unmerge Cells'],
];

/** The name DialogHost knows the warning merging gives by; its target is the MergeKind. */
export const MERGE_WARNING = 'mergeWarning';

/** The areas a merge makes from the selection: each range, or each row of it for Merge Across. */
export function mergeTargets(ranges: readonly RangeRef[], kind: MergeKind): RangeRef[] {
  const targets =
    kind === 'across'
      ? ranges.flatMap((range) =>
          Array.from({ length: range.bottom - range.top + 1 }, (_, i) => ({
            ...range,
            top: range.top + i,
            bottom: range.top + i,
          })),
        )
      : ranges.slice();
  return targets.filter((range) => rangeSize(range) > 1);
}

/** The cells of an area besides its top-left one, which merging empties. */
function restOf(range: RangeRef): RangeRef[] {
  const rest: RangeRef[] = [];
  if (range.right > range.left) rest.push({ ...range, bottom: range.top, left: range.left + 1 });
  if (range.bottom > range.top) rest.push({ ...range, top: range.top + 1 });
  return rest;
}

/** Whether merging would throw away values: an area holds something besides its top-left cell. */
export function mergeDiscards(sheet: Sheet, ranges: readonly RangeRef[], kind: MergeKind): boolean {
  if (kind === 'unmerge') return false;
  return mergeTargets(ranges, kind).some((target) =>
    restOf(target).some((part) => {
      let found = false;
      forEachCellIn(sheet, part, (cell) => {
        found = hasContent(cell);
        return !found;
      });
      return found;
    }),
  );
}

/**
 * Merges or unmerges the selection as Excel's Merge & Center menu does.
 * Merge & Center on a merged cell unmerges it. The values of every cell
 * but each area's top-left are cleared, so ask first (mergeDiscards).
 */
export function mergeCells(store: SheetsStore, kind: MergeKind): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { ranges, active } = state.selection;
  const unmerging =
    kind === 'unmerge' ||
    (kind === 'center' && mergeAt(sheet, active.row, active.col) !== undefined);
  const label = MERGE_KINDS.find(([each]) => each === kind)?.[1] ?? 'Merge';
  state.transact(label, (tx) => {
    if (unmerging) {
      tx.setMerges(
        sheet.id,
        sheet.merges.filter((merge) => !ranges.some((range) => rangesOverlap(range, merge))),
      );
      return;
    }
    const targets = mergeTargets(ranges, kind);
    if (targets.length === 0) return;
    const kept = sheet.merges.filter(
      (merge) => !targets.some((target) => rangesOverlap(target, merge)),
    );
    tx.clearContents(sheet.id, targets.flatMap(restOf));
    tx.setMerges(sheet.id, [...kept, ...targets]);
    if (kind === 'center') tx.patchStyle(sheet.id, targets, { hAlign: 'center' });
  });
}

/** Merges, first asking through MERGE_WARNING when values would be lost. */
export function mergeOrAsk(store: SheetsStore, kind: MergeKind): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const unmergesInstead =
    kind === 'center' &&
    mergeAt(sheet, state.selection.active.row, state.selection.active.col) !== undefined;
  if (!unmergesInstead && mergeDiscards(sheet, state.selection.ranges, kind))
    state.openDialog(MERGE_WARNING, kind);
  else mergeCells(store, kind);
}
