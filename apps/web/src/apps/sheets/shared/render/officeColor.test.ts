import { describe, expect, it } from 'vitest';

import { fromOfficeColor, toOfficeColor } from './officeColor';

describe('palette colours', () => {
  it('reads hex, theme colours with their shade, and auto', () => {
    expect(fromOfficeColor('#ff0000')).toBe('#FF0000');
    expect(fromOfficeColor('accent1')).toEqual({ theme: 4 });
    expect(fromOfficeColor('accent2+40')).toEqual({ theme: 5, tint: 0.4 });
    expect(fromOfficeColor('text1-25')).toEqual({ theme: 1, tint: -0.25 });
    expect(fromOfficeColor('auto')).toBeNull();
  });

  it('names a workbook colour as the palette does, both ways', () => {
    for (const color of ['#c00000', 'accent6', 'background2-10', 'text2+80'])
      expect(toOfficeColor(fromOfficeColor(color))).toBe(color);
    expect(toOfficeColor(null)).toBeUndefined();
  });
});
