import { describe, expect, it } from 'vitest';

import type { CfRule } from '../../../shared/model/conditionalFormat';
import { parseSqref } from '../../../shared/model/rangeList';

import {
  canStopIfTrue,
  entriesToRules,
  moveShown,
  setAppliesTo,
  shownEntries,
  toEntries,
} from './manager';

const rule = (sqref: string, formula: string): CfRule => ({
  type: 'expression',
  formula,
  ranges: parseSqref(sqref),
  stopIfTrue: false,
});

const rules = [rule('A1:A5', 'a'), rule('C1:C5', 'c'), rule('A3:B4', 'ab')];

describe('Rules Manager draft', () => {
  it('shows Applies to as absolute references', () => {
    expect(toEntries(rules).map((entry) => entry.appliesTo)).toEqual([
      '=$A$1:$A$5',
      '=$C$1:$C$5',
      '=$A$3:$B$4',
    ]);
  });

  it('lists the rules touching the selection, or the whole sheet', () => {
    const entries = toEntries(rules);
    expect(shownEntries(entries, 'selection', parseSqref('A4'))).toEqual([0, 2]);
    expect(shownEntries(entries, 'sheet', parseSqref('A4'))).toEqual([0, 1, 2]);
  });

  it('moves a rule past the next listed one', () => {
    const entries = toEntries(rules);
    const moved = moveShown(entries, [0, 2], 2, -1);
    expect(moved.map((entry) => entry.rule)).toEqual([rules[2], rules[1], rules[0]]);
    expect(moveShown(entries, [0, 2], 0, -1)).toEqual(entries);
  });

  it('takes Applies to ranges once typed, and refuses saving a bad one', () => {
    const [first] = toEntries(rules);
    if (!first) throw new Error('no entry');
    const typed = setAppliesTo(first, '=$A$1:$A$9,$D$1');
    expect(typed.rule.ranges).toEqual(parseSqref('A1:A9 D1'));
    const half = setAppliesTo(first, '=$A$1:');
    expect(half.rule.ranges).toEqual(first.rule.ranges);
    expect(entriesToRules([typed])).toEqual({ rules: [typed.rule] });
    expect(entriesToRules([typed, half])).toEqual({
      index: 1,
      problem: 'The reference must be to the active sheet or a valid range.',
    });
  });

  it('greys Stop If True for bars, scales and icons', () => {
    expect(canStopIfTrue(rules[0]!)).toBe(true);
    expect(
      canStopIfTrue({
        type: 'colorScale',
        ranges: [],
        stopIfTrue: false,
        colorScale: { stops: [] },
      }),
    ).toBe(false);
  });
});
