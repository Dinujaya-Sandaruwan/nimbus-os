import { describe, expect, it } from 'vitest';

import { parseSqref } from '../../../shared/model/rangeList';
import { createValidation, type DataValidation } from '../../../shared/model/validation';

import { clearValidationIn, selectionValidation, setValidation } from './rules';

const rule = (sqref: string, patch: Partial<DataValidation> = {}): DataValidation => ({
  ...createValidation(parseSqref(sqref)),
  type: 'whole',
  formula1: '1',
  formula2: '9',
  ...patch,
});

describe('selectionValidation', () => {
  const rules = [rule('A1:A5'), rule('C1:C5', { formula2: '5' })];

  it('finds no rule, one on all or part of the selection, or several', () => {
    expect(selectionValidation(rules, parseSqref('E1'))).toEqual({ state: 'none' });
    expect(selectionValidation(rules, parseSqref('A2:A3'))).toMatchObject({
      state: 'one',
      partial: false,
    });
    expect(selectionValidation(rules, parseSqref('A5:A6'))).toMatchObject({
      state: 'one',
      partial: true,
    });
    expect(selectionValidation(rules, parseSqref('A1:C1'))).toEqual({ state: 'mixed' });
  });
});

describe('clearValidationIn', () => {
  it('cuts the ranges out of each rule, dropping emptied ones', () => {
    const left = clearValidationIn([rule('A1:A5'), rule('B1')], parseSqref('A3:B3 B1'));
    expect(left.map((item) => item.ranges)).toEqual([parseSqref('A1:A2 A4:A5')]);
  });
});

describe('setValidation', () => {
  it('puts the rule on the selection in place of what was there', () => {
    const next = setValidation([rule('A1:A5')], parseSqref('A2'), rule('A2', { formula1: '3' }));
    expect(next).toHaveLength(2);
    expect(next[1]).toMatchObject({ ranges: parseSqref('A2'), formula1: '3' });
  });

  it('changes every rule with the old settings when applying to all', () => {
    const before = rule('A1');
    const next = setValidation(
      [rule('A1'), rule('D4:D6'), rule('F1', { formula1: '2' })],
      parseSqref('A1'),
      rule('A1', { formula1: '5' }),
      { before },
    );
    expect(next.map((item) => item.formula1)).toEqual(['5', '2', '5']);
    expect(next[0]?.ranges).toEqual(parseSqref('D4:D6'));
  });

  it('takes an empty rule off the cells', () => {
    const next = setValidation([rule('A1:A3')], parseSqref('A1:A3'), createValidation([]));
    expect(next).toEqual([]);
  });
});
