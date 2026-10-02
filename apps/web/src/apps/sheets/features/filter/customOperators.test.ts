import { describe, expect, it } from 'vitest';

import {
  fromCustomCondition,
  operatorOptions,
  presetConditions,
  toCustomCondition,
  type FilterOperator,
} from './customOperators';

describe('custom operators', () => {
  it('lists comparisons by column kind, then the text patterns', () => {
    expect(
      operatorOptions('date')
        .slice(2, 4)
        .map(([, label]) => label),
    ).toEqual(['is after', 'is after or equal to']);
    expect(operatorOptions('number')).toHaveLength(12);
    expect(operatorOptions('text').at(-1)).toEqual(['notContains', 'does not contain']);
  });

  it('keeps patterns as wildcards and reads them back', () => {
    const cases: [FilterOperator, string][] = [
      ['beginsWith', 'ab*'],
      ['notBeginsWith', 'ab*'],
      ['endsWith', '*ab'],
      ['notEndsWith', '*ab'],
      ['contains', '*ab*'],
      ['notContains', '*ab*'],
    ];
    for (const [operator, stored] of cases) {
      const condition = toCustomCondition({ operator, value: 'ab' });
      expect(condition.value).toBe(stored);
      expect(fromCustomCondition(condition)).toEqual({ operator, value: 'ab' });
    }
  });

  it('leaves other wildcards and comparisons alone', () => {
    expect(fromCustomCondition({ operator: 'equal', value: 'a?c*' })).toEqual({
      operator: 'equal',
      value: 'a?c*',
    });
    expect(fromCustomCondition({ operator: 'greaterThan', value: '5' })).toEqual({
      operator: 'greaterThan',
      value: '5',
    });
    expect(fromCustomCondition({ operator: 'equal', value: '*' })).toEqual({
      operator: 'equal',
      value: '*',
    });
  });

  it('opens Between on two bounds and the rest on one blank comparison', () => {
    expect(presetConditions('between').map((c) => c.operator)).toEqual([
      'greaterThanOrEqual',
      'lessThanOrEqual',
    ]);
    expect(presetConditions('contains')).toEqual([{ operator: 'contains', value: '' }]);
    expect(presetConditions('custom')).toEqual([{ operator: 'equal', value: '' }]);
  });
});
