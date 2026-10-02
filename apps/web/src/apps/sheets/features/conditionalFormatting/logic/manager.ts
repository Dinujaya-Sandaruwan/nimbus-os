import type { RangeRef } from '../../../shared/model/address';
import { usesFormat, type CfRule } from '../../../shared/model/conditionalFormat';
import {
  formatRangeList,
  parseRangeList,
  rangeListsOverlap,
} from '../../../shared/model/rangeList';

/**
 * The Conditional Formatting Rules Manager's draft: the sheet's rules,
 * each with its Applies to box as typed, edited until OK or Apply.
 */

export interface ManagerEntry {
  rule: CfRule;
  /** The Applies to box's text, which may not be a reference yet. */
  appliesTo: string;
}

export function toEntries(rules: readonly CfRule[] | undefined): ManagerEntry[] {
  return (rules ?? []).map((rule) => ({ rule, appliesTo: formatRangeList(rule.ranges) }));
}

/** The entries Show formatting rules for lists: all, or those touching the selection. */
export function shownEntries(
  entries: readonly ManagerEntry[],
  scope: 'selection' | 'sheet',
  selection: readonly RangeRef[],
): number[] {
  const all = entries.map((_, i) => i);
  if (scope === 'sheet') return all;
  return all.filter((i) => {
    const entry = entries[i];
    return entry !== undefined && rangeListsOverlap(entry.rule.ranges, selection);
  });
}

/**
 * Move Up or Move Down: the entry swaps places with the one listed next
 * to it, which may not be its neighbour in the sheet's whole list.
 */
export function moveShown(
  entries: readonly ManagerEntry[],
  shown: readonly number[],
  index: number,
  step: -1 | 1,
): ManagerEntry[] {
  const at = shown.indexOf(index);
  const other = shown[at + step];
  const a = entries[index];
  const b = other === undefined ? undefined : entries[other];
  if (at < 0 || other === undefined || !a || !b) return [...entries];
  const next = [...entries];
  next[index] = b;
  next[other] = a;
  return next;
}

/** Edits an entry's Applies to box, taking the ranges when the text names some. */
export function setAppliesTo(entry: ManagerEntry, text: string): ManagerEntry {
  const ranges = parseRangeList(text);
  return { rule: ranges ? { ...entry.rule, ranges } : entry.rule, appliesTo: text };
}

/** Stop If True means nothing to data bars, colour scales and icon sets, so Excel greys it. */
export const canStopIfTrue = (rule: CfRule) => usesFormat(rule);

/**
 * The rules OK or Apply saves, or the first entry whose Applies to box
 * isn't a reference, with Excel's complaint.
 */
export function entriesToRules(
  entries: readonly ManagerEntry[],
): { rules: CfRule[] } | { index: number; problem: string } {
  const rules: CfRule[] = [];
  for (const [index, entry] of entries.entries()) {
    const ranges = parseRangeList(entry.appliesTo);
    if (!ranges)
      return { index, problem: 'The reference must be to the active sheet or a valid range.' };
    rules.push({ ...entry.rule, ranges });
  }
  return { rules };
}
