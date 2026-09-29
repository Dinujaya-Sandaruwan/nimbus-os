import { OFFICE_THEME } from '../../../shared/model/theme';
import type { Theme, ThemeColors } from '../../../shared/model/types';
import { attr, find, kid } from '../xml';

/**
 * `theme1.xml` back to a theme: its twelve colours and its heading and
 * body fonts. Whatever the file leaves out is Office's.
 */

function slotColor(slot: Element | undefined): string | undefined {
  const rgb = attr(kid(slot, 'a:srgbClr'), 'val');
  // The system colours (window text, window) carry what they last were.
  const value = rgb ?? attr(kid(slot, 'a:sysClr'), 'lastClr');
  return value && /^[0-9a-f]{6}$/i.test(value) ? `#${value.toLowerCase()}` : undefined;
}

export function readTheme(doc: Document | null): Theme {
  const root = doc?.documentElement;
  if (!root) return OFFICE_THEME;
  const scheme = find(root, 'a:clrScheme');
  const colors = { ...OFFICE_THEME.colors };
  for (const slot of Object.keys(colors) as (keyof ThemeColors)[]) {
    const color = slotColor(kid(scheme, `a:${slot}`));
    if (color) colors[slot] = color;
  }
  const fonts = find(root, 'a:fontScheme');
  const typeface = (name: string) => {
    const face = attr(kid(kid(fonts, name), 'a:latin'), 'typeface');
    return face === null || face === '' ? undefined : face;
  };
  return {
    name: attr(root, 'name') ?? OFFICE_THEME.name,
    fonts: {
      major: typeface('a:majorFont') ?? OFFICE_THEME.fonts.major,
      minor: typeface('a:minorFont') ?? OFFICE_THEME.fonts.minor,
    },
    colors,
  };
}
