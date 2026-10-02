import { parseSheetA1, rangeToA1, type RangeRef } from '../../shared/model/address';

/** A range as the table dialogs show it: `=$A$1:$D$5`. */
export const rangeText = (range: RangeRef): string => `=${rangeToA1(range, true)}`;

/** The range typed into a table dialog, with or without `=` and `$`s; undefined when it isn't one. */
export function readRangeText(text: string): RangeRef | undefined {
  const parsed = parseSheetA1(text.trim().replace(/^=/, '').trim());
  if (!parsed) return undefined;
  const { top, left, bottom, right } = parsed.ref;
  return { top, left, bottom, right };
}

export const BAD_REFERENCE = "The reference isn't valid.";
