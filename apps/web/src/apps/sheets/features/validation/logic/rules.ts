import type { RangeRef } from '../../../shared/model/address';
import { rangeListsOverlap, subtractRanges } from '../../../shared/model/rangeList';
import type { DataValidation } from '../../../shared/model/validation';

import { keepsRule, sameSettings } from './dialog';

/**
 * Putting Data Validation rules on cells and taking them off, as the
 * dialog's OK and Clear All and Excel's questions before it opens do.
 */

/** Excel's question when the selection holds more than one rule; Yes opens the dialog empty. */
export const MIXED_QUESTION =
  'The selection contains more than one type of validation.\nErase current settings and continue?';

/** Excel's question when only part of the selection has the rule; Yes extends it to all. */
export const PARTIAL_QUESTION =
  'The selection contains some cells without Data Validation settings.\n\nDo you want to extend Data Validation to these cells?';

export type SelectionValidation =
  { state: 'none' } | { state: 'one'; rule: DataValidation; partial: boolean } | { state: 'mixed' };

/** What the selection holds before the dialog opens: no rule, one (on some cells or all), or several. */
export function selectionValidation(
  rules: readonly DataValidation[] | undefined,
  selection: readonly RangeRef[],
): SelectionValidation {
  const touching = (rules ?? []).filter((rule) => rangeListsOverlap(rule.ranges, selection));
  const [rule] = touching;
  if (!rule) return { state: 'none' };
  if (touching.length > 1) return { state: 'mixed' };
  return { state: 'one', rule, partial: subtractRanges(selection, rule.ranges).length > 0 };
}

/** The rules with `ranges` taken out of each, dropping those left with no cells. */
export function clearValidationIn(
  rules: readonly DataValidation[] | undefined,
  ranges: readonly RangeRef[],
): DataValidation[] {
  const kept: DataValidation[] = [];
  for (const rule of rules ?? []) {
    if (!rangeListsOverlap(rule.ranges, ranges)) {
      kept.push(rule);
      continue;
    }
    const left = subtractRanges(rule.ranges, ranges);
    if (left.length) kept.push({ ...rule, ranges: left });
  }
  return kept;
}

/**
 * The rules after the dialog's OK: `rule` on `selection` in place of what
 * was there (nothing, when `keepsRule` says it's empty), and with
 * `applyToAll` every other rule with `before`'s settings changed to it.
 */
export function setValidation(
  rules: readonly DataValidation[] | undefined,
  selection: readonly RangeRef[],
  rule: DataValidation,
  applyToAll?: { before: DataValidation },
): DataValidation[] {
  let next = clearValidationIn(rules, selection);
  if (applyToAll) {
    const { before } = applyToAll;
    next = next.flatMap((other) => {
      if (!sameSettings(other, before)) return [other];
      return keepsRule(rule) ? [{ ...rule, ranges: other.ranges }] : [];
    });
  }
  if (keepsRule(rule)) next.push({ ...rule, ranges: [...selection] });
  return next;
}
