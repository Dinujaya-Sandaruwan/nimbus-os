import { OFFICE_THEME, type OfficeTheme, type ThemeColors } from '@/components/office/theme';

import { attr, find, kid } from '../../../shared/ooxml/xml';

function slotColor(slot: Element | undefined): string | undefined {
  const rgb = attr(kid(slot, 'srgbClr'), 'val');
  // The system colours (window text, window) carry what they last were.
  const value = rgb ?? attr(kid(slot, 'sysClr'), 'lastClr');
  return value && /^[0-9a-f]{6}$/i.test(value) ? `#${value.toLowerCase()}` : undefined;
}

/**
 * `theme1.xml` as a theme: its twelve colours, which theme colours in
 * styles refer to, and its heading and body fonts. Whatever the file
 * leaves out (LibreOffice and Google Sheets may write no theme) is Office's.
 */
export function readTheme(doc: Document | null): OfficeTheme {
  const root = doc?.documentElement;
  if (!root) return OFFICE_THEME;
  const scheme = find(root, 'clrScheme');
  const colors = { ...OFFICE_THEME.colors };
  for (const slot of Object.keys(colors) as (keyof ThemeColors)[]) {
    const color = slotColor(kid(scheme, slot));
    if (color) colors[slot] = color;
  }
  const fonts = find(root, 'fontScheme');
  const typeface = (name: string) => {
    const face = attr(kid(kid(fonts, name), 'latin'), 'typeface');
    return face === null || face === '' ? undefined : face;
  };
  return {
    name: attr(root, 'name') ?? OFFICE_THEME.name,
    fonts: {
      major: typeface('majorFont') ?? OFFICE_THEME.fonts.major,
      minor: typeface('minorFont') ?? OFFICE_THEME.fonts.minor,
    },
    colors,
  };
}
