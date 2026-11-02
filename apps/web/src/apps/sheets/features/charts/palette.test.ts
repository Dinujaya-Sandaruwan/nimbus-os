import { describe, expect, it } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import { COLOR_SCHEMES, chartHex, seriesColor, shaded } from './palette';

describe('seriesColor', () => {
  it('deals the six accents, then darker and lighter variations', () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => seriesColor('colorful1', i))).toEqual([
      'accent1',
      'accent2',
      'accent3',
      'accent4',
      'accent5',
      'accent6',
    ]);
    expect(seriesColor('colorful1', 6)).toBe('accent1-40');
    expect(seriesColor('colorful1', 13)).toBe('accent2+20');
  });

  it('cycles the accents of the other colourful palettes', () => {
    expect([0, 1, 2, 3].map((i) => seriesColor('colorful2', i))).toEqual([
      'accent2',
      'accent4',
      'accent6',
      'accent2-40',
    ]);
    expect(seriesColor('colorful3', 1)).toBe('accent5');
  });

  it('shades one colour across a monochromatic palette', () => {
    expect([0, 1, 2].map((i) => seriesColor('monochromatic1', i, 3))).toEqual([
      'accent1-50',
      'accent1',
      'accent1+50',
    ]);
    expect(seriesColor('monochromatic8', 0, 3)).toBe('accent1+50');
    expect(seriesColor('monochromatic7', 0, 2)).toBe('text1+15');
  });

  it('lists the thirteen monochromatic palettes after the four colourful ones', () => {
    expect(COLOR_SCHEMES).toHaveLength(17);
  });
});

describe('colour helpers', () => {
  it('write shades into colour strings and resolve them', () => {
    expect(shaded('accent1', 0)).toBe('accent1');
    expect(shaded('accent1', 40)).toBe('accent1+40');
    expect(chartHex('accent1', OFFICE_THEME)).toBe('#4472c4');
    expect(chartHex('text1+35', OFFICE_THEME)).toBe('#595959');
  });
});
