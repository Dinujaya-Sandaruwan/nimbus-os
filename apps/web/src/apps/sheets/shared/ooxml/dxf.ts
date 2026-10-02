import { builtinFormatCode, builtinFormatId } from '../format/catalog';
import { LEGACY_PALETTE } from '../format/palette';
import type { DiffFormat } from '../model/conditionalFormat';
import type { BorderEdge, BorderStyle, Color, FillPattern, Underline } from '../model/styles';

import { attr, boolAttr, el, kid, numAttr, type AttrValue } from './xml';

/**
 * Differential formats (`<dxf>`), the partial formats conditional
 * formatting and table styles lay over a cell's own: only what is there
 * is set. A solid fill keeps its colour in `bgColor`, as Excel writes it,
 * where a cell's fill would use `fgColor`.
 */

const INDEXED = [...LEGACY_PALETTE.slice(0, 8), ...LEGACY_PALETTE];
const UNDERLINES: readonly string[] = ['single', 'double', 'singleAccounting', 'doubleAccounting'];
const EDGES = [
  ['left', 'borderLeft'],
  ['right', 'borderRight'],
  ['top', 'borderTop'],
  ['bottom', 'borderBottom'],
] as const;

/** A colour element's colour, or undefined when it has none (or is Automatic). */
export function readDxfColor(node: Element | undefined): Color | undefined {
  if (!node || boolAttr(node, 'auto', false)) return undefined;
  const theme = numAttr(node, 'theme');
  if (theme !== undefined && theme >= 0) {
    const tint = numAttr(node, 'tint');
    return tint ? { theme, tint } : { theme };
  }
  const rgb = /^(?:[0-9a-f]{2})?([0-9a-f]{6})$/i.exec(attr(node, 'rgb') ?? '');
  if (rgb?.[1]) return `#${rgb[1].toUpperCase()}`;
  const indexed = numAttr(node, 'indexed');
  return indexed === undefined ? undefined : INDEXED[indexed];
}

/** A model colour as a colour element's attributes. */
export function dxfColorAttrs(color: Color): Record<string, AttrValue> {
  if (typeof color !== 'string')
    return { theme: color.theme, tint: color.tint === 0 ? undefined : color.tint };
  const hex = color.replace(/^#/, '').toUpperCase();
  return { rgb: /^[0-9A-F]{6}$/.test(hex) ? `FF${hex}` : 'FF000000' };
}

function flag(font: Element | undefined, name: string): boolean | undefined {
  const node = kid(font, name);
  return node ? boolAttr(node, 'val', true) : undefined;
}

function readEdge(node: Element | undefined): BorderEdge | undefined {
  const style = attr(node, 'style');
  if (!node || !style || style === 'none') return undefined;
  return { style: style as BorderStyle, color: readDxfColor(kid(node, 'color')) ?? '#000000' };
}

/** What a `<dxf>` changes. */
export function readDxf(node: Element | undefined): DiffFormat {
  const format: DiffFormat = {};
  if (!node) return format;
  const font = kid(node, 'font');
  if (font) {
    const color = readDxfColor(kid(font, 'color'));
    if (color !== undefined) format.fontColor = color;
    const bold = flag(font, 'b');
    if (bold !== undefined) format.bold = bold;
    const italic = flag(font, 'i');
    if (italic !== undefined) format.italic = italic;
    const strike = flag(font, 'strike');
    if (strike !== undefined) format.strike = strike;
    const u = kid(font, 'u');
    if (u) {
      const val = attr(u, 'val') ?? 'single';
      format.underline = UNDERLINES.includes(val) ? (val as Underline) : 'none';
    }
  }
  const numFmt = kid(node, 'numFmt');
  if (numFmt) {
    const code = attr(numFmt, 'formatCode') ?? builtinFormatCode(numAttr(numFmt, 'numFmtId') ?? 0);
    if (code) format.numFmt = code;
  }
  const pattern = kid(kid(node, 'fill'), 'patternFill');
  if (pattern) {
    const type = attr(pattern, 'patternType') ?? 'solid';
    const bg = readDxfColor(kid(pattern, 'bgColor'));
    const fg = readDxfColor(kid(pattern, 'fgColor'));
    if (type === 'solid') {
      const color = bg ?? fg;
      if (color !== undefined) format.fill = { pattern: 'solid', color };
    } else if (type !== 'none') {
      format.fill = {
        pattern: type as FillPattern,
        color: bg ?? '#FFFFFF',
        patternColor: fg ?? '#000000',
      };
    }
  }
  const border = kid(node, 'border');
  for (const [name, key] of EDGES) {
    const alias = name === 'left' ? 'start' : name === 'right' ? 'end' : undefined;
    const edge = readEdge(kid(border, name) ?? (alias ? kid(border, alias) : undefined));
    if (edge) format[key] = edge;
  }
  return format;
}

function edgeXml(name: string, edge: BorderEdge | undefined): string | undefined {
  return edge && el(name, { style: edge.style }, el('color', dxfColorAttrs(edge.color)));
}

/** A whole `<dxf>` for the format, its parts in the order the schema wants. */
export function dxfXml(format: DiffFormat): string {
  const fontParts = [
    format.bold !== undefined && el('b', { val: format.bold ? undefined : false }),
    format.italic !== undefined && el('i', { val: format.italic ? undefined : false }),
    format.strike !== undefined && el('strike', { val: format.strike ? undefined : false }),
    format.underline !== undefined &&
      el('u', { val: format.underline === 'single' ? undefined : format.underline }),
    format.fontColor !== undefined && el('color', dxfColorAttrs(format.fontColor)),
  ];
  const fill = format.fill;
  const fillXml =
    fill &&
    el(
      'fill',
      {},
      el(
        'patternFill',
        { patternType: fill.pattern === 'solid' ? undefined : fill.pattern },
        fill.pattern !== 'solid' && el('fgColor', dxfColorAttrs(fill.patternColor ?? '#000000')),
        el('bgColor', dxfColorAttrs(fill.color)),
      ),
    );
  const edges = EDGES.map(([name, key]) => edgeXml(name, format[key]));
  return el(
    'dxf',
    {},
    fontParts.some(Boolean) && el('font', {}, fontParts),
    format.numFmt !== undefined &&
      el('numFmt', {
        // Excel reads a dxf's format by its code; the id only has to be one.
        numFmtId: builtinFormatId(format.numFmt) ?? 164,
        formatCode: format.numFmt,
      }),
    fillXml,
    edges.some(Boolean) && el('border', {}, edges),
  );
}
