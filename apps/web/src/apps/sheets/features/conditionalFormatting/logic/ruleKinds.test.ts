import { describe, expect, it } from 'vitest';

import { defaultRule, kindOf, ruleProblem, valueStyleOf, withValueStyle } from './ruleKinds';

describe('rule kinds', () => {
  it('starts each kind with Excel defaults and finds the kind of a rule', () => {
    for (const kind of [
      'values',
      'contains',
      'topBottom',
      'average',
      'uniqueDup',
      'formula',
    ] as const)
      expect(kindOf(defaultRule(kind, []))).toBe(kind);
    const scale = withValueStyle(defaultRule('values', []), 'scale3');
    expect(valueStyleOf(scale)).toBe('scale3');
    expect(valueStyleOf(withValueStyle(scale, 'iconSet'))).toBe('iconSet');
  });

  it('holds OK back until the rule is complete', () => {
    expect(ruleProblem(defaultRule('contains', []))).toBe('Enter a value or a formula.');
    expect(ruleProblem(defaultRule('formula', []))).toBe('Enter a formula.');
    expect(
      ruleProblem({
        ...defaultRule('topBottom', []),
        type: 'top10',
        rank: 101,
        percent: true,
        bottom: false,
      }),
    ).toMatch(/between 1 and 100/);
    expect(ruleProblem(withValueStyle(defaultRule('values', []), 'scale3'))).toBeUndefined();
  });
});
