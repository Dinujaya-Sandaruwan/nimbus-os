import { describe, expect, it } from 'vitest';

import type { CfRule } from '../../../shared/model/conditionalFormat';
import { formatSqref, parseSqref } from '../../../shared/model/rangeList';

import {
  addRule,
  clearRulesIn,
  describeRule,
  duplicateRule,
  formulaToInput,
  inputToFormula,
  moveRule,
  rulesTouching,
} from './rules';

const rule = (
  sqref: string,
  type: 'duplicateValues' | 'uniqueValues' = 'duplicateValues',
): CfRule => ({
  ranges: parseSqref(sqref),
  stopIfTrue: false,
  type,
});

describe('rule list edits', () => {
  it('puts new rules on top and moves, duplicates and finds them', () => {
    const rules = addRule([rule('A1:A5')], rule('C1', 'uniqueValues'));
    expect(rules.map((r) => r.type)).toEqual(['uniqueValues', 'duplicateValues']);
    expect(moveRule(rules, 1, -1).map((r) => r.type)).toEqual(['duplicateValues', 'uniqueValues']);
    expect(moveRule(rules, 0, -1)).toEqual(rules);
    expect(duplicateRule(rules, 0)).toHaveLength(3);
    expect(rulesTouching(rules, parseSqref('A3:B3'))).toEqual([1]);
  });

  it('clears rules from the selected cells, dropping rules left with none', () => {
    const left = clearRulesIn([rule('A1:A5'), rule('C1:C2')], parseSqref('A2:A3 C1:C2'));
    expect(left).toHaveLength(1);
    expect(formatSqref(left[0]!.ranges)).toBe('A1 A4:A5');
  });
});

describe('quick dialog values', () => {
  it('turns typed values into rule formulas and back', () => {
    expect(inputToFormula('5')).toBe('5');
    expect(inputToFormula('=$B$1')).toBe('$B$1');
    expect(inputToFormula('say "hi"')).toBe('"say ""hi"""');
    expect(formulaToInput('"say ""hi"""')).toBe('say "hi"');
    expect(formulaToInput('$B$1')).toBe('=$B$1');
    expect(formulaToInput('-2.5')).toBe('-2.5');
  });

  it('describes rules as the Rules Manager does', () => {
    const base = { ranges: [], stopIfTrue: false };
    expect(describeRule({ ...base, type: 'cellIs', operator: 'greaterThan', formula1: '5' })).toBe(
      'Cell Value > 5',
    );
    expect(
      describeRule({
        ...base,
        type: 'cellIs',
        operator: 'between',
        formula1: '"a"',
        formula2: '$B$1',
      }),
    ).toBe('Cell Value between "a" and =$B$1');
    expect(describeRule({ ...base, type: 'top10', rank: 10, percent: true, bottom: true })).toBe(
      'Bottom 10%',
    );
    expect(
      describeRule({ ...base, type: 'aboveAverage', below: false, equal: false, stdDev: 2 }),
    ).toBe('2 std dev above Average');
  });
});
