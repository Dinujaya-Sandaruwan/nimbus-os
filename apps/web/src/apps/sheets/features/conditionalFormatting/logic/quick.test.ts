import { describe, expect, it } from 'vitest';

import { quickRule, type QuickAnswers } from './quick';

const answers: QuickAnswers = { a: '', b: '', period: 'yesterday', unique: false, rank: 10 };
const RED = { fontColor: '#9C0006' as const };

describe('quickRule', () => {
  it('makes Cell Value rules from typed values, waiting for empty boxes', () => {
    expect(quickRule('greaterThan', answers, [], RED)).toBeUndefined();
    expect(quickRule('between', { ...answers, a: '1', b: '=$C$1' }, [], RED)).toMatchObject({
      type: 'cellIs',
      operator: 'between',
      formula1: '1',
      formula2: '$C$1',
    });
    expect(quickRule('equal', { ...answers, a: 'yes' }, [], RED)).toMatchObject({
      formula1: '"yes"',
    });
  });

  it('makes the Top/Bottom and other rules', () => {
    expect(quickRule('bottomPercent', { ...answers, rank: 5 }, [], RED)).toMatchObject({
      type: 'top10',
      rank: 5,
      bottom: true,
      percent: true,
    });
    expect(quickRule('duplicateValues', { ...answers, unique: true }, [], RED)?.type).toBe(
      'uniqueValues',
    );
    expect(quickRule('belowAverage', answers, [], RED)).toMatchObject({
      type: 'aboveAverage',
      below: true,
    });
    expect(quickRule('textContains', { ...answers, a: 'ab' }, [], RED)).toMatchObject({
      text: 'ab',
    });
  });
});
