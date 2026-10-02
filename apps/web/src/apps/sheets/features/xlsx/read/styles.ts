import { builtinFormatCode } from '../../../shared/format/catalog';
import {
  DEFAULT_STYLE,
  type BorderEdge,
  type BorderStyle,
  type CellStyle,
  type Color,
  type Fill,
  type FillPattern,
  type HorizontalAlign,
  type Underline,
  type VerticalAlign,
} from '../../../shared/model/styles';
import { attr, boolAttr, kid, kids, numAttr } from '../../../shared/ooxml/xml';

import { colorReader, indexedPalette, sameColor, type ReadColor } from './colors';

/**
 * styles.xml as model styles: each `cellXfs` entry (what a cell's `s`
 * names) flattened into a CellStyle from its font, fill, border, number
 * format, alignment and protection. Attributes Sheets has no place for
 * (font family and charset, `applyX` flags, named cell styles) are left
 * behind.
 */
export interface ReadStyles {
  /** A CellStyle per `cellXfs` index. */
  xfs: CellStyle[];
  /** The `<dxf>` differential formats (conditional formatting and tables use them), as they are. */
  dxfs: Element[];
  /** Custom number formats by `numFmtId`. */
  numFmts: Map<number, string>;
  readColor: ReadColor;
}

type FontPart = Pick<
  CellStyle,
  'fontName' | 'fontSize' | 'bold' | 'italic' | 'underline' | 'strike' | 'fontColor' | 'vertAlign'
>;

type BorderPart = Pick<
  CellStyle,
  | 'borderTop'
  | 'borderBottom'
  | 'borderLeft'
  | 'borderRight'
  | 'borderDiagonalUp'
  | 'borderDiagonalDown'
>;

const UNDERLINES = new Set<string>(['single', 'double', 'singleAccounting', 'doubleAccounting']);
const PATTERNS = new Set<string>([
  'solid',
  'darkGray',
  'mediumGray',
  'lightGray',
  'gray125',
  'gray0625',
  'darkHorizontal',
  'darkVertical',
  'darkDown',
  'darkUp',
  'darkGrid',
  'darkTrellis',
  'lightHorizontal',
  'lightVertical',
  'lightDown',
  'lightUp',
  'lightGrid',
  'lightTrellis',
]);
const BORDER_STYLES = new Set<string>([
  'thin',
  'medium',
  'thick',
  'hair',
  'dotted',
  'dashed',
  'double',
  'mediumDashed',
  'dashDot',
  'mediumDashDot',
  'dashDotDot',
  'mediumDashDotDot',
  'slantDashDot',
]);
const H_ALIGNS = new Set<string>([
  'general',
  'left',
  'center',
  'right',
  'fill',
  'justify',
  'centerContinuous',
  'distributed',
]);
const V_ALIGNS = new Set<string>(['top', 'center', 'bottom', 'justify', 'distributed']);
const READING_ORDERS = ['context', 'ltr', 'rtl'] as const;

/** An on/off child like `<b/>` or `<b val="0"/>`. */
const flag = (parent: Element, name: string) => {
  const node = kid(parent, name);
  return node ? boolAttr(node, 'val', true) : false;
};

const solidColor = (color: Color | null | undefined, fallback: Color): Color => color ?? fallback;

function readFont(font: Element, read: ReadColor, base: Color | null | undefined): FontPart {
  const u = kid(font, 'u');
  const underline = u ? (attr(u, 'val') ?? 'single') : 'none';
  const vertAlign = attr(kid(font, 'vertAlign'), 'val');
  const color = read(kid(font, 'color'));
  return {
    fontName: attr(kid(font, 'name'), 'val') ?? DEFAULT_STYLE.fontName,
    fontSize: numAttr(kid(font, 'sz'), 'val') ?? DEFAULT_STYLE.fontSize,
    bold: flag(font, 'b'),
    italic: flag(font, 'i'),
    strike: flag(font, 'strike'),
    underline: UNDERLINES.has(underline) ? (underline as Underline) : 'none',
    vertAlign: vertAlign === 'superscript' || vertAlign === 'subscript' ? vertAlign : 'baseline',
    // The workbook's own default text colour (Text 1, in Excel) is Automatic.
    fontColor: !color || sameColor(color, base) ? null : color,
  };
}

function readFill(fill: Element | undefined, read: ReadColor): Fill | null {
  const pattern = kid(fill, 'patternFill');
  if (pattern) {
    const type = attr(pattern, 'patternType') ?? 'none';
    if (!PATTERNS.has(type)) return null;
    const fg = read(kid(pattern, 'fgColor'));
    const bg = read(kid(pattern, 'bgColor'));
    if (type === 'solid') return { pattern: 'solid', color: solidColor(fg ?? bg, '#000000') };
    return {
      pattern: type as FillPattern,
      color: solidColor(bg, '#FFFFFF'),
      patternColor: solidColor(fg, '#000000'),
    };
  }
  const gradient = kid(fill, 'gradientFill');
  if (!gradient) return null;
  const stops = kids(gradient, 'stop').flatMap((stop) => {
    const color = read(kid(stop, 'color'));
    return color ? [{ position: numAttr(stop, 'position') ?? 0, color }] : [];
  });
  const first = stops[0];
  if (!first) return null;
  const at = (name: string) => numAttr(gradient, name) ?? 0;
  return {
    pattern: 'solid',
    color: first.color,
    gradient: {
      type: attr(gradient, 'type') === 'path' ? 'path' : 'linear',
      degree: at('degree'),
      left: at('left'),
      right: at('right'),
      top: at('top'),
      bottom: at('bottom'),
      stops,
    },
  };
}

function readEdge(edge: Element | undefined, read: ReadColor): BorderEdge | null {
  const style = attr(edge, 'style');
  if (!style || !BORDER_STYLES.has(style)) return null;
  return { style: style as BorderStyle, color: solidColor(read(kid(edge, 'color')), '#000000') };
}

function readBorder(border: Element | undefined, read: ReadColor): BorderPart {
  const edge = (...names: string[]) => {
    for (const name of names) {
      const found = readEdge(kid(border, name), read);
      if (found) return found;
    }
    return null;
  };
  const diagonal = edge('diagonal');
  return {
    borderTop: edge('top'),
    borderBottom: edge('bottom'),
    borderLeft: edge('left', 'start'),
    borderRight: edge('right', 'end'),
    borderDiagonalUp: boolAttr(border, 'diagonalUp', false) ? diagonal : null,
    borderDiagonalDown: boolAttr(border, 'diagonalDown', false) ? diagonal : null,
  };
}

/** `textRotation`: 0 to 90 counter-clockwise, 91 to 180 clockwise (as -1 to -90), 255 stacked. */
function rotation(value: number | undefined): number {
  if (value === undefined || value < 0) return 0;
  if (value === 255) return 255;
  if (value > 90 && value <= 180) return 90 - value;
  return value <= 90 ? value : 0;
}

function readXf(
  xf: Element,
  parts: { fonts: FontPart[]; fills: (Fill | null)[]; borders: BorderPart[] },
  numFmts: Map<number, string>,
): CellStyle {
  const at = <T>(list: T[], name: string, fallback: T) => list[numAttr(xf, name) ?? 0] ?? fallback;
  const fmtId = numAttr(xf, 'numFmtId') ?? 0;
  const align = kid(xf, 'alignment');
  const protection = kid(xf, 'protection');
  const horizontal = attr(align, 'horizontal') ?? 'general';
  const vertical = attr(align, 'vertical') ?? 'bottom';
  return {
    ...DEFAULT_STYLE,
    ...at(parts.fonts, 'fontId', DEFAULT_STYLE),
    fill: at(parts.fills, 'fillId', null),
    ...at(parts.borders, 'borderId', DEFAULT_STYLE),
    numFmt: numFmts.get(fmtId) ?? builtinFormatCode(fmtId) ?? 'General',
    hAlign: H_ALIGNS.has(horizontal) ? (horizontal as HorizontalAlign) : 'general',
    vAlign: V_ALIGNS.has(vertical) ? (vertical as VerticalAlign) : 'bottom',
    wrap: boolAttr(align, 'wrapText', false),
    shrink: boolAttr(align, 'shrinkToFit', false),
    readingOrder: READING_ORDERS[numAttr(align, 'readingOrder') ?? 0] ?? 'context',
    indent: Math.max(0, Math.min(250, numAttr(align, 'indent') ?? 0)),
    rotation: rotation(numAttr(align, 'textRotation')),
    locked: boolAttr(protection, 'locked', true),
    hidden: boolAttr(protection, 'hidden', false),
  };
}

export function readStyles(doc: Document | null): ReadStyles {
  const root = doc?.documentElement;
  const readColor = colorReader(indexedPalette(root));
  const numFmts = new Map<number, string>();
  for (const fmt of kids(kid(root, 'numFmts'), 'numFmt')) {
    const id = numAttr(fmt, 'numFmtId');
    const code = attr(fmt, 'formatCode');
    if (id !== undefined && code !== null) numFmts.set(id, code);
  }
  const fontNodes = kids(kid(root, 'fonts'), 'font');
  const base = readColor(kid(fontNodes[0], 'color'));
  const parts = {
    fonts: fontNodes.map((font) => readFont(font, readColor, base)),
    fills: kids(kid(root, 'fills'), 'fill').map((fill) => readFill(fill, readColor)),
    borders: kids(kid(root, 'borders'), 'border').map((border) => readBorder(border, readColor)),
  };
  const xfs = kids(kid(root, 'cellXfs'), 'xf').map((xf) => readXf(xf, parts, numFmts));
  return { xfs, dxfs: kids(kid(root, 'dxfs'), 'dxf'), numFmts, readColor };
}
