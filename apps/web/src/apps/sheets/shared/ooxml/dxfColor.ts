import { LEGACY_PALETTE } from '../format/palette';
import type { Color } from '../model/styles';

import { attr, boolAttr, el, kidAt, numAttr, type AttrValue } from './xml';

/**
 * The colours sorts and filters keep in differential formats (`<dxf>` in
 * styles.xml): Sort On Cell Color and Filter by Color point at a dxf whose
 * fill holds the colour, Font Color at one whose font does.
 */

/** Excel's indexed colours: the 8 basic ones, then the 56 of the legacy palette. */
const INDEXED = [...LEGACY_PALETTE.slice(0, 8), ...LEGACY_PALETTE];

/** A model colour as a colour element's attributes: `rgb` in ARGB, or `theme` and `tint`. */
export function colorAttrs(color: Color): Record<string, AttrValue> {
  if (typeof color !== 'string')
    return { theme: color.theme, tint: color.tint === 0 ? undefined : color.tint };
  const hex = color.replace(/^#/, '').toUpperCase();
  return { rgb: /^[0-9A-F]{6}$/.test(hex) ? `FF${hex}` : 'FF000000' };
}

/**
 * A colour element as the model keeps it; null for Automatic (`auto`, or
 * the system colours 64 and 65), undefined when it names none.
 */
export function readColorElement(node: Element | undefined): Color | null | undefined {
  if (!node) return undefined;
  if (boolAttr(node, 'auto', false)) return null;
  const theme = numAttr(node, 'theme');
  if (theme !== undefined && theme >= 0) {
    const tint = numAttr(node, 'tint');
    return tint ? { theme, tint } : { theme };
  }
  const rgb = attr(node, 'rgb')?.replace(/^#/, '');
  if (rgb && /^(?:[0-9a-f]{2})?[0-9a-f]{6}$/i.test(rgb)) return `#${rgb.slice(-6).toUpperCase()}`;
  const indexed = numAttr(node, 'indexed');
  return indexed === undefined ? undefined : (INDEXED[indexed] ?? null);
}

/** A dxf filling cells with `color`; null is No Fill. */
export function fillDxf(color: Color | null): string {
  if (color === null)
    return el('dxf', {}, el('fill', {}, el('patternFill', { patternType: 'none' })));
  const attrs = colorAttrs(color);
  return el(
    'dxf',
    {},
    el(
      'fill',
      {},
      el('patternFill', { patternType: 'solid' }, el('fgColor', attrs), el('bgColor', attrs)),
    ),
  );
}

/** A dxf colouring text `color`; null is Automatic. */
export function fontDxf(color: Color | null): string {
  return el(
    'dxf',
    {},
    el('font', {}, el('color', color === null ? { auto: true } : colorAttrs(color))),
  );
}

/**
 * The fill colour of a dxf: a solid fill's colour is its `bgColor` in a
 * dxf (unlike a cell format's), though some writers use `fgColor`. Null
 * is No Fill.
 */
export function dxfFillColor(dxf: Element | undefined): Color | null {
  const fill = kidAt(dxf, 'fill', 'patternFill');
  if (!fill || attr(fill, 'patternType') === 'none') return null;
  return (
    readColorElement(kidAt(fill, 'bgColor')) ?? readColorElement(kidAt(fill, 'fgColor')) ?? null
  );
}

/** The font colour of a dxf; null is Automatic. */
export function dxfFontColor(dxf: Element | undefined): Color | null {
  return readColorElement(kidAt(dxf, 'font', 'color')) ?? null;
}
