import { describe, expect, it } from 'vitest';

import { createColorScale, createIconSet, defaultThresholds, iconCount } from './conditionalFormat';

describe('conditional format defaults', () => {
  it('split icon sets evenly by percent, as Excel does', () => {
    expect(iconCount('3Arrows')).toBe(3);
    expect(iconCount('5Boxes')).toBe(5);
    expect(defaultThresholds(3).map((t) => t.value)).toEqual(['0', '33', '67']);
    expect(defaultThresholds(4).map((t) => t.value)).toEqual(['0', '25', '50', '75']);
    expect(createIconSet('5Quarters').thresholds.map((t) => t.value)).toEqual([
      '0',
      '20',
      '40',
      '60',
      '80',
    ]);
  });

  it('put a three-colour scale’s midpoint at the 50th percentile', () => {
    expect(createColorScale('#F8696B', '#63BE7B', '#FFEB84').stops.map((s) => s.cfvo)).toEqual([
      { type: 'min' },
      { type: 'percentile', value: '50' },
      { type: 'max' },
    ]);
    expect(createColorScale('#FFFFFF', '#63BE7B').stops).toHaveLength(2);
  });
});
