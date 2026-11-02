import { describe, expect, it } from 'vitest';

import { blend, parseRgb, resolveColor } from './colors';

/** Within one step a channel of Excel's own palette swatch. */
function near(actual: string, expected: string): void {
  const a = parseRgb(actual);
  parseRgb(expected).forEach((v, i) => {
    expect(Math.abs((a[i] ?? 0) - v)).toBeLessThanOrEqual(1);
  });
}

describe('conditional formatting colours', () => {
  it('look up and tint theme colours as Excel’s palette shows them', () => {
    expect(resolveColor('#638ec6')).toBe('#638EC6');
    expect(resolveColor({ theme: 4 })).toBe('#4472C4');
    near(resolveColor({ theme: 4, tint: 0.5999938962981048 }), '#B4C6E7');
    near(resolveColor({ theme: 4, tint: -0.249977111117893 }), '#2F5597');
    near(resolveColor({ theme: 5, tint: 0.5999938962981048 }), '#F8CBAD');
    near(resolveColor({ theme: 0, tint: -0.1499984740745262 }), '#D9D9D9');
  });

  it('blend between two colours', () => {
    expect(blend('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(blend('#F8696B', '#63BE7B', 0)).toBe('#F8696B');
  });
});
