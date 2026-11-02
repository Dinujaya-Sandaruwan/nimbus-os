import { describe, expect, it } from 'vitest';

import { parseSqref } from '../../../shared/model/rangeList';
import { createValidation, type DataValidation } from '../../../shared/model/validation';

import { boxLabels, boxText, keepsRule, ruleFromBoxes, sameSettings } from './dialog';

const draft = (patch: Partial<DataValidation>): DataValidation => ({
  ...createValidation(parseSqref('A1:A5')),
  ...patch,
});

describe('boxLabels', () => {
  it('names the boxes as Excel does for each type and operator', () => {
    expect(boxLabels('whole', 'between')).toEqual(['Minimum', 'Maximum']);
    expect(boxLabels('decimal', 'equal')).toEqual(['Value']);
    expect(boxLabels('textLength', 'notEqual')).toEqual(['Length']);
    expect(boxLabels('date', 'greaterThan')).toEqual(['Start date']);
    expect(boxLabels('time', 'lessThanOrEqual')).toEqual(['End time']);
    expect(boxLabels('list', 'between')).toEqual(['Source']);
    expect(boxLabels('custom', 'between')).toEqual(['Formula']);
    expect(boxLabels('any', 'between')).toEqual([]);
  });
});

describe('boxText', () => {
  it('shows dates and times as typed, lists unquoted and formulas with =', () => {
    expect(boxText('45292', 'date')).toBe('1/1/2024');
    expect(boxText('0.375', 'time')).toBe('9:00:00 AM');
    expect(boxText('"Yes,No"', 'list')).toBe('Yes,No');
    expect(boxText('$C$1:$C$4', 'list')).toBe('=$C$1:$C$4');
    expect(boxText('B1*2', 'whole')).toBe('=B1*2');
    expect(boxText('10', 'whole')).toBe('10');
  });
});

describe('ruleFromBoxes', () => {
  it('turns typed text into the formulas Excel keeps', () => {
    expect(ruleFromBoxes(draft({ type: 'date' }), ['1/1/2024', '=B1'])).toMatchObject({
      rule: { formula1: '45292', formula2: 'B1' },
    });
    expect(ruleFromBoxes(draft({ type: 'list' }), ['Yes,"No"', ''])).toMatchObject({
      rule: { formula1: '"Yes,""No"""' },
    });
    const single = ruleFromBoxes(draft({ type: 'whole', operator: 'equal', formula2: '9' }), [
      '3',
      '9',
    ]);
    expect(single).toEqual({ rule: expect.not.objectContaining({ formula2: '9' }) as unknown });
  });

  it('complains about empty boxes, wrong constants and reversed bounds', () => {
    expect(ruleFromBoxes(draft({ type: 'whole' }), ['1', ''])).toEqual({
      problem: 'You must enter a value in the Maximum box.',
    });
    expect(ruleFromBoxes(draft({ type: 'whole' }), ['1.5', '3'])).toEqual({
      problem: 'The Minimum must be a whole number.',
    });
    expect(ruleFromBoxes(draft({ type: 'date', operator: 'equal' }), ['soon', ''])).toEqual({
      problem: 'The Date must be a date.',
    });
    expect(ruleFromBoxes(draft({ type: 'decimal' }), ['5', '1'])).toEqual({
      problem: 'The Maximum must be greater than or equal to the Minimum.',
    });
  });

  it('keeps no formula for Any value', () => {
    expect(ruleFromBoxes(draft({ formula1: '3' }), ['3', ''])).toMatchObject({
      rule: { type: 'any', formula1: '' },
    });
  });
});

describe('sameSettings', () => {
  it('compares everything but the ranges', () => {
    const a = draft({ type: 'whole', formula1: '1' });
    expect(sameSettings(a, { ...a, ranges: parseSqref('C3') })).toBe(true);
    expect(sameSettings(a, { ...a, formula1: '2' })).toBe(false);
  });
});

describe('keepsRule', () => {
  it('drops Any value unless it has an input message to show', () => {
    expect(keepsRule(draft({}))).toBe(false);
    expect(keepsRule(draft({ prompt: 'Type a code' }))).toBe(true);
    expect(keepsRule(draft({ prompt: 'Type a code', showInputMessage: false }))).toBe(false);
    expect(keepsRule(draft({ type: 'whole', formula1: '1', formula2: '2' }))).toBe(true);
  });
});
