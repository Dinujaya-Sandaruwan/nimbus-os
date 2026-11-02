/**
 * Colours between the Office kit's form (`accent1+40`, `text1-25`, `#rrggbb`)
 * and DrawingML's (`schemeClr` with `lumMod` and `lumOff`).
 */
import { normalizeHex, parseThemeColor, shadeHex } from '@/components/office/color';

import type { ClrMap, Color } from '../../shared/model/types';

import { attr, kids, numAttr } from './xml';

const TO_SCHEME: Record<string, string> = {
  background1: 'bg1',
  text1: 'tx1',
  background2: 'bg2',
  text2: 'tx2',
  hyperlink: 'hlink',
  followedHyperlink: 'folHlink',
};

const FROM_SCHEME: Record<string, string> = {
  bg1: 'background1',
  tx1: 'text1',
  bg2: 'background2',
  tx2: 'text2',
  hlink: 'hyperlink',
  folHlink: 'followedHyperlink',
};

/** A colour as its DrawingML element, with transparency when there is any. */
export function colorXml(color: Color, alpha?: number): string {
  const alphaXml =
    alpha === undefined || alpha >= 1 ? '' : `<a:alpha val="${Math.round(alpha * 100000)}"/>`;
  const hex = normalizeHex(color);
  if (hex) {
    const value = hex.slice(1).toUpperCase();
    return alphaXml
      ? `<a:srgbClr val="${value}">${alphaXml}</a:srgbClr>`
      : `<a:srgbClr val="${value}"/>`;
  }
  const ref = parseThemeColor(color);
  if (!ref) return `<a:srgbClr val="000000">${alphaXml}</a:srgbClr>`;
  const name = TO_SCHEME[ref.slot] ?? ref.slot;
  let inner = '';
  if (ref.shade > 0)
    inner = `<a:lumMod val="${(100 - ref.shade) * 1000}"/><a:lumOff val="${ref.shade * 1000}"/>`;
  else if (ref.shade < 0) inner = `<a:lumMod val="${(100 + ref.shade) * 1000}"/>`;
  inner += alphaXml;
  return inner
    ? `<a:schemeClr val="${name}">${inner}</a:schemeClr>`
    : `<a:schemeClr val="${name}"/>`;
}

const PRESET: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  lime: '#00ff00',
  blue: '#0000ff',
  yellow: '#ffff00',
  orange: '#ffa500',
  purple: '#800080',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  navy: '#000080',
  teal: '#008080',
  maroon: '#800000',
  cyan: '#00ffff',
  magenta: '#ff00ff',
};

export interface ReadColor {
  color: Color;
  alpha?: number;
}

/** What a colour element's `schemeClr` means here, given the master's colour map. */
function schemeSlot(value: string, clrMap: ClrMap): string {
  if (value in FROM_SCHEME) return FROM_SCHEME[value] ?? value;
  // dk1, lt1, dk2 and lt2 name the theme's colours directly.
  if (value === 'dk1' || value === 'lt1' || value === 'dk2' || value === 'lt2') {
    if (clrMap.tx1 === value) return 'text1';
    if (clrMap.bg1 === value) return 'background1';
    if (clrMap.tx2 === value) return 'text2';
    if (clrMap.bg2 === value) return 'background2';
    return value.startsWith('dk') ? 'text1' : 'background1';
  }
  return value;
}

/** Reads the colour element inside `parent`; `placeholder` stands in for `phClr`. */
export function readColor(
  parent: Element | null | undefined,
  clrMap: ClrMap,
  placeholder?: ReadColor,
): ReadColor | null {
  const el = kids(parent).find((child) =>
    ['srgbClr', 'schemeClr', 'sysClr', 'prstClr', 'scrgbClr', 'hslClr'].includes(child.localName),
  );
  if (!el) return null;
  let base: ReadColor | null;
  if (el.localName === 'srgbClr')
    base = { color: `#${(attr(el, 'val') ?? '000000').toLowerCase()}` };
  else if (el.localName === 'sysClr')
    base = { color: `#${(attr(el, 'lastClr') ?? '000000').toLowerCase()}` };
  else if (el.localName === 'prstClr') base = { color: PRESET[attr(el, 'val') ?? ''] ?? '#000000' };
  else if (el.localName === 'schemeClr') {
    const value = attr(el, 'val') ?? 'tx1';
    base =
      value === 'phClr'
        ? (placeholder ?? { color: 'text1' })
        : { color: schemeSlot(value, clrMap) };
  } else if (el.localName === 'scrgbClr') {
    const channel = (name: string) =>
      Math.round(((numAttr(el, name) ?? 0) / 100000) * 255)
        .toString(16)
        .padStart(2, '0');
    base = { color: `#${channel('r')}${channel('g')}${channel('b')}` };
  } else base = { color: '#000000' };

  let { color } = base;
  let alpha = base.alpha;
  let lumMod: number | undefined;
  let lumOff: number | undefined;
  for (const change of kids(el)) {
    const value = numAttr(change, 'val') ?? 0;
    if (change.localName === 'alpha') alpha = value / 100000;
    else if (change.localName === 'lumMod') lumMod = value / 1000;
    else if (change.localName === 'lumOff') lumOff = value / 1000;
    else if (change.localName === 'tint') lumOff = 100 - value / 1000;
    else if (change.localName === 'shade') lumMod = value / 1000;
  }
  if (lumOff !== undefined && lumOff > 0) color = withShade(color, Math.round(lumOff));
  else if (lumMod !== undefined && lumMod < 100)
    color = withShade(color, -Math.round(100 - lumMod));
  return alpha === undefined ? { color } : { color, alpha };
}

function withShade(color: Color, shade: number): Color {
  // A shade on a colour that already has one, as a theme format's phClr can.
  const ref = parseThemeColor(color);
  if (ref) return `${ref.slot}${shade > 0 ? '+' : ''}${String(shade)}`;
  return shadeHex(normalizeHex(color) ?? '#000000', shade);
}
