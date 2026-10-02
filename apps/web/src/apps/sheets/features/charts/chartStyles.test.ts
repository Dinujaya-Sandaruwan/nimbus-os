import { describe, expect, it } from 'vitest';

import { CHART_STYLES, chartStyle } from './chartStyles';

describe('chartStyle', () => {
  it('numbers the gallery from one', () => {
    expect(CHART_STYLES.map((style) => style.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('falls back to Style 1 for styles Sheets does not draw', () => {
    expect(chartStyle(7).background).toBe('text1+25');
    expect(chartStyle(42).name).toBe('Style 1');
  });
});
