import type { ChartFill, ChartFont, ChartLine, LineDash, ShapeFormat } from '../model/charts';

import { attr, el, kid, kids, numAttr, type Markup } from './xml';

/**
 * DrawingML's colours, fills, outlines and text properties (`a:` elements),
 * as charts, shapes and text boxes write them in `spPr` and `txPr`.
 * Colours are Office colour strings, as components/office/color.ts reads
 * them: `accent1`, `accent1-25` (darker 25%), `text1+50` (lighter 50%),
 * `#rrggbb`. Office writes lighter and darker as `lumMod` and `lumOff`;
 * transparency (0 to 1) as `alpha`. Line widths are points; DrawingML keeps
 * them in EMUs (12700 to a point).
 */

export const EMU_PER_POINT = 12700;

/** Office colour slot names and the DrawingML scheme colours they're written as. */
const SCHEME_OUT: Record<string, string> = {
  background1: 'bg1',
  text1: 'tx1',
  background2: 'bg2',
  text2: 'tx2',
  hyperlink: 'hlink',
  followedHyperlink: 'folHlink',
};

const SCHEME_IN: Record<string, string> = {
  bg1: 'background1',
  lt1: 'background1',
  tx1: 'text1',
  dk1: 'text1',
  bg2: 'background2',
  lt2: 'background2',
  tx2: 'text2',
  dk2: 'text2',
  hlink: 'hyperlink',
  folHlink: 'followedHyperlink',
};

const pct = (fraction: number) => Math.round(fraction * 100000);

/** A colour element (`a:schemeClr` or `a:srgbClr`), with its transparency. */
export function colorXml(color: string, transparency?: number): string {
  const alpha =
    transparency !== undefined && transparency > 0
      ? el('a:alpha', { val: pct(1 - Math.min(1, transparency)) })
      : null;
  const hex = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (hex?.[1]) return el('a:srgbClr', { val: hex[1].toUpperCase() }, alpha);
  const match = /^([a-zA-Z]+\d?)([+-]\d+)?$/.exec(color);
  const slot = match?.[1] ?? 'text1';
  const shade = Number(match?.[2] ?? 0);
  const mods: Markup[] = [];
  if (shade > 0)
    mods.push(
      el('a:lumMod', { val: pct(1 - shade / 100) }),
      el('a:lumOff', { val: pct(shade / 100) }),
    );
  else if (shade < 0) mods.push(el('a:lumMod', { val: pct(1 + shade / 100) }));
  return el('a:schemeClr', { val: SCHEME_OUT[slot] ?? slot }, mods, alpha);
}

/** `a:solidFill` round a colour. */
export function solidFillXml(color: string, transparency?: number): string {
  return el('a:solidFill', {}, colorXml(color, transparency));
}

/** A colour read from a colour element, with its transparency. */
export function readColorElement(
  element: Element | undefined,
): { color: string; transparency?: number } | undefined {
  if (!element) return undefined;
  let color: string | undefined;
  const val = attr(element, 'val');
  switch (element.localName) {
    case 'srgbClr':
      color = val ? `#${val.toLowerCase()}` : undefined;
      break;
    case 'sysClr': {
      const last = attr(element, 'lastClr');
      color = last ? `#${last.toLowerCase()}` : val === 'window' ? '#ffffff' : '#000000';
      break;
    }
    case 'schemeClr':
      color = val ? (SCHEME_IN[val] ?? val) : undefined;
      break;
    case 'prstClr':
      color = val === 'white' ? '#ffffff' : '#000000';
      break;
    default:
      return undefined;
  }
  if (!color) return undefined;
  const lumMod = numAttr(kid(element, 'lumMod'), 'val');
  const lumOff = numAttr(kid(element, 'lumOff'), 'val');
  if (!color.startsWith('#')) {
    if (lumOff !== undefined && lumOff > 0) color += `+${String(Math.round(lumOff / 1000))}`;
    else if (lumMod !== undefined && lumMod < 100000)
      color += `-${String(Math.round(100 - lumMod / 1000))}`;
  }
  const alpha = numAttr(kid(element, 'alpha'), 'val');
  const result: { color: string; transparency?: number } = { color };
  if (alpha !== undefined && alpha < 100000)
    result.transparency = Math.round((1 - alpha / 100000) * 100) / 100;
  return result;
}

const COLOR_ELEMENTS = ['srgbClr', 'schemeClr', 'sysClr', 'prstClr', 'scrgbClr', 'hslClr'];

/** The colour element among an element's children (as a `solidFill`'s). */
export function readColorIn(parent: Element | undefined) {
  return readColorElement(kids(parent).find((k) => COLOR_ELEMENTS.includes(k.localName)));
}

/** A fill's markup: `a:noFill` or `a:solidFill`; nothing for Automatic. */
export function fillXml(fill: ChartFill | undefined): Markup {
  if (!fill) return null;
  if (fill.type === 'none') return el('a:noFill');
  return solidFillXml(fill.color, fill.transparency);
}

/** A fill read from the children of `spPr`; undefined when it has none (Automatic). */
export function readFill(parent: Element | undefined): ChartFill | undefined {
  if (kid(parent, 'noFill')) return { type: 'none' };
  const solid = kid(parent, 'solidFill');
  // A gradient or picture reads as its first colour, the closest a solid fill comes.
  const gradient = kid(kid(kid(parent, 'gradFill'), 'gsLst'), 'gs');
  const color = readColorIn(solid ?? gradient);
  if (!color) return undefined;
  const fill: ChartFill = { type: 'solid', color: color.color };
  if (color.transparency !== undefined) fill.transparency = color.transparency;
  return fill;
}

const DASH_OUT: Record<LineDash, string> = {
  solid: 'solid',
  roundDot: 'sysDot',
  squareDot: 'sysDash',
  dash: 'dash',
  dashDot: 'dashDot',
  longDash: 'lgDash',
};

const DASH_IN: Record<string, LineDash> = {
  solid: 'solid',
  sysDot: 'roundDot',
  dot: 'roundDot',
  sysDash: 'squareDot',
  dash: 'dash',
  dashDot: 'dashDot',
  sysDashDot: 'dashDot',
  lgDash: 'longDash',
  lgDashDot: 'longDash',
  lgDashDotDot: 'longDash',
  sysDashDotDot: 'dashDot',
};

/** An outline's `a:ln`; nothing when every part of it is Automatic. */
export function lineXml(line: ChartLine | undefined): Markup {
  if (!line) return null;
  if (line.none) return el('a:ln', {}, el('a:noFill'));
  if (line.color === undefined && line.width === undefined && line.dash === undefined) return null;
  return el(
    'a:ln',
    { w: line.width === undefined ? undefined : Math.round(line.width * EMU_PER_POINT) },
    line.color !== undefined && solidFillXml(line.color, line.transparency),
    line.dash && el('a:prstDash', { val: DASH_OUT[line.dash] }),
  );
}

/** An `a:ln` read back; undefined when it holds nothing. */
export function readLine(ln: Element | undefined): ChartLine | undefined {
  if (!ln) return undefined;
  if (kid(ln, 'noFill')) return { none: true };
  const line: ChartLine = {};
  const width = numAttr(ln, 'w');
  if (width !== undefined) line.width = Math.round((width / EMU_PER_POINT) * 100) / 100;
  const color = readColorIn(kid(ln, 'solidFill'));
  if (color) {
    line.color = color.color;
    if (color.transparency !== undefined) line.transparency = color.transparency;
  }
  const dash = attr(kid(ln, 'prstDash'), 'val');
  if (dash && DASH_IN[dash]) line.dash = DASH_IN[dash];
  return Object.keys(line).length ? line : undefined;
}

/** A shape's `spPr` (prefix `c:` for charts, `xdr:` for drawings); nothing when all of it is Automatic. */
export function spPrXml(
  format: ShapeFormat | undefined,
  prefix = 'c',
  before: Markup = null,
): Markup {
  const body = [before, fillXml(format?.fill), lineXml(format?.line)];
  if (!body.some(Boolean)) return null;
  return el(`${prefix}:spPr`, {}, body);
}

/** A `spPr` read into a format; undefined when it sets nothing. */
export function readSpPr(spPr: Element | undefined): ShapeFormat | undefined {
  if (!spPr) return undefined;
  const format: ShapeFormat = {};
  const fill = readFill(spPr);
  if (fill) format.fill = fill;
  const line = readLine(kid(spPr, 'ln'));
  if (line) format.line = line;
  return Object.keys(format).length ? format : undefined;
}

/** A font's attributes and fill, as an `a:defRPr` or `a:rPr` holds them. */
export function runPropsXml(
  name: string,
  font: ChartFont | undefined,
  extra: Record<string, string> = {},
) {
  return el(
    name,
    {
      ...extra,
      sz: font?.size === undefined ? undefined : Math.round(font.size * 100),
      b: font?.bold,
      i: font?.italic,
    },
    font?.color !== undefined && solidFillXml(font.color),
  );
}

/** A font read from an `a:defRPr` or `a:rPr`; undefined when it sets nothing. */
export function readRunProps(props: Element | undefined): ChartFont | undefined {
  if (!props) return undefined;
  const font: ChartFont = {};
  const size = numAttr(props, 'sz');
  if (size !== undefined) font.size = size / 100;
  const bold = attr(props, 'b');
  if (bold !== null) font.bold = bold === '1' || bold === 'true';
  const italic = attr(props, 'i');
  if (italic !== null) font.italic = italic === '1' || italic === 'true';
  const color = readColorIn(kid(props, 'solidFill'));
  if (color) font.color = color.color;
  return Object.keys(font).length ? font : undefined;
}
