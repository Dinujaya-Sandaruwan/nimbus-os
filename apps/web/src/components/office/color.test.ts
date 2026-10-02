import { describe, expect, it } from 'vitest';

import {
  colorLabel,
  contrastText,
  highlightLabel,
  paletteShades,
  resolveColor,
  shadeHex,
} from './color';
import { OFFICE_THEME } from './theme';

describe('Office colours', () => {
  it('shades theme colours the way Office does', () => {
    expect(resolveColor('accent1', OFFICE_THEME)).toBe('#4472c4');
    expect(resolveColor('accent1-25', OFFICE_THEME)).toBe('#2f5597');
    expect(resolveColor('accent1+40', OFFICE_THEME)).toBe('#8faadc');
    expect(resolveColor('text1+15', OFFICE_THEME)).toBe('#262626');
    expect(resolveColor('auto', OFFICE_THEME)).toBeNull();
    expect(resolveColor('#ABC', OFFICE_THEME)).toBe('#aabbcc');
    expect(shadeHex('#ffffff', -50)).toBe('#808080');
  });

  it('offers darker shades of white and lighter shades of black', () => {
    expect(paletteShades('background1', OFFICE_THEME)[0]).toBeLessThan(0);
    expect(paletteShades('text1', OFFICE_THEME)[0]).toBeGreaterThan(0);
    expect(paletteShades('accent1', OFFICE_THEME)).toEqual([80, 60, 40, -25, -50]);
  });

  it('names colours as the palette ScreenTips do', () => {
    expect(colorLabel('accent1+40')).toBe('Accent 1, Lighter 40%');
    expect(colorLabel('background1-5')).toBe('Background 1, Darker 5%');
    expect(colorLabel('#FF0000')).toBe('Red');
    expect(colorLabel('#123456')).toBe('RGB(18, 52, 86)');
    expect(colorLabel('auto')).toBe('Automatic');
    expect(highlightLabel('darkCyan')).toBe('Teal');
    expect(highlightLabel('yellow')).toBe('Yellow');
  });

  it('picks readable text for a background', () => {
    expect(contrastText('#1f3864')).toBe('#ffffff');
    expect(contrastText('#ffff00')).toBe('#000000');
  });
});
