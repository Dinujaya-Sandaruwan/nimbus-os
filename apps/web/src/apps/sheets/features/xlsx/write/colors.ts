import type { Color } from '../../../shared/model/styles';
import type { AttrValue } from '../../../shared/ooxml/xml';

/** A model colour as a colour element's attributes: `rgb` in ARGB, or `theme` and `tint`. */
export function colorAttrs(color: Color): Record<string, AttrValue> {
  if (typeof color !== 'string')
    return { theme: color.theme, tint: color.tint === 0 ? undefined : color.tint };
  const hex = color.replace(/^#/, '').toUpperCase();
  return { rgb: /^[0-9A-F]{6}$/.test(hex) ? `FF${hex}` : 'FF000000' };
}
