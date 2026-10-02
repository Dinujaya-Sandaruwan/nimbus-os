import { builtinFormatId, FIRST_CUSTOM_FORMAT_ID } from '../../../shared/format/catalog';
import {
  DEFAULT_STYLE,
  getStyle,
  type BorderEdge,
  type CellStyle,
  type StyleTable,
} from '../../../shared/model/styles';
import { el, NS, part, type AttrValue } from '../../../shared/ooxml/xml';

import { colorAttrs } from './colors';

/** Markup interned by its text: the index of each distinct entry, in order. */
class Interned {
  readonly list: string[] = [];
  private readonly indexes = new Map<string, number>();

  constructor(...initial: string[]) {
    for (const markup of initial) this.indexOf(markup);
  }

  indexOf(markup: string): number {
    let index = this.indexes.get(markup);
    if (index === undefined) {
      index = this.list.length;
      this.list.push(markup);
      this.indexes.set(markup, index);
    }
    return index;
  }
}

const NO_FILL = el('fill', {}, el('patternFill', { patternType: 'none' }));
// Excel reserves the second fill for gray125, whatever cells use.
const GRAY_125 = el('fill', {}, el('patternFill', { patternType: 'gray125' }));
const NO_BORDER = el('border', {}, '<left/><right/><top/><bottom/><diagonal/>');

function fontXml(style: CellStyle, scheme: boolean): string {
  return el(
    'font',
    {},
    style.bold && el('b'),
    style.italic && el('i'),
    style.strike && el('strike'),
    style.underline !== 'none' &&
      el('u', { val: style.underline === 'single' ? undefined : style.underline }),
    style.vertAlign !== 'baseline' && el('vertAlign', { val: style.vertAlign }),
    el('sz', { val: style.fontSize }),
    // Automatic is Text 1, as Excel writes its default font.
    el('color', style.fontColor === null ? { theme: 1 } : colorAttrs(style.fontColor)),
    el('name', { val: style.fontName }),
    el('family', { val: 2 }),
    scheme && el('scheme', { val: 'minor' }),
  );
}

function fillXml({ fill }: CellStyle): string {
  if (!fill) return NO_FILL;
  const { gradient } = fill;
  if (gradient) {
    const path = gradient.type === 'path';
    return el(
      'fill',
      {},
      el(
        'gradientFill',
        {
          type: path ? 'path' : undefined,
          degree: !path && gradient.degree ? gradient.degree : undefined,
          left: path && gradient.left ? gradient.left : undefined,
          right: path && gradient.right ? gradient.right : undefined,
          top: path && gradient.top ? gradient.top : undefined,
          bottom: path && gradient.bottom ? gradient.bottom : undefined,
        },
        gradient.stops.map((stop) =>
          el('stop', { position: stop.position }, el('color', colorAttrs(stop.color))),
        ),
      ),
    );
  }
  if (fill.pattern === 'solid')
    return el(
      'fill',
      {},
      el(
        'patternFill',
        { patternType: 'solid' },
        el('fgColor', colorAttrs(fill.color)),
        el('bgColor', { indexed: 64 }),
      ),
    );
  return el(
    'fill',
    {},
    el(
      'patternFill',
      { patternType: fill.pattern },
      el('fgColor', fill.patternColor ? colorAttrs(fill.patternColor) : { indexed: 64 }),
      el('bgColor', colorAttrs(fill.color)),
    ),
  );
}

const edgeXml = (name: string, edge: BorderEdge | null) =>
  edge ? el(name, { style: edge.style }, el('color', colorAttrs(edge.color))) : el(name);

function borderXml(style: CellStyle): string {
  // A cell has one diagonal line style, drawn either way or both.
  const diagonal = style.borderDiagonalUp ?? style.borderDiagonalDown;
  return el(
    'border',
    {
      diagonalUp: style.borderDiagonalUp ? 1 : undefined,
      diagonalDown: style.borderDiagonalDown ? 1 : undefined,
    },
    edgeXml('left', style.borderLeft),
    edgeXml('right', style.borderRight),
    edgeXml('top', style.borderTop),
    edgeXml('bottom', style.borderBottom),
    edgeXml('diagonal', diagonal),
  );
}

function alignmentXml(style: CellStyle): string | null {
  // Excel indents only text aligned left, right or distributed.
  const hAlign = style.indent > 0 && style.hAlign === 'general' ? 'left' : style.hAlign;
  const attrs: Record<string, AttrValue> = {
    horizontal: hAlign === 'general' ? undefined : hAlign,
    vertical: style.vAlign === 'bottom' ? undefined : style.vAlign,
    textRotation:
      style.rotation === 0 ? undefined : style.rotation < 0 ? 90 - style.rotation : style.rotation,
    wrapText: style.wrap ? 1 : undefined,
    indent: style.indent > 0 ? style.indent : undefined,
    shrinkToFit: style.shrink ? 1 : undefined,
    readingOrder: style.readingOrder === 'ltr' ? 1 : style.readingOrder === 'rtl' ? 2 : undefined,
  };
  return Object.values(attrs).some((value) => value !== undefined) ? el('alignment', attrs) : null;
}

function protectionXml(style: CellStyle): string | null {
  if (style.locked && !style.hidden) return null;
  return el('protection', {
    locked: style.locked ? undefined : 0,
    hidden: style.hidden ? 1 : undefined,
  });
}

/**
 * styles.xml, built from the styles cells use as they're written: each
 * model style becomes a `cellXfs` entry pointing at its font, fill,
 * border and number format, each of those written once however many
 * styles share it. Entry 0 is Normal, Calibri 11, as Excel requires.
 */
export class StylesWriter {
  private readonly fonts: Interned;
  private readonly fills = new Interned(NO_FILL, GRAY_125);
  private readonly borders = new Interned(NO_BORDER);
  private readonly numFmts = new Map<string, number>();
  private readonly xfs: Interned;
  private readonly xfIds = new Map<number, number>();
  private readonly dxfs: string[] = [];

  /**
   * `minorFont` is the theme's body font: the default font is written as
   * the theme's (`<scheme val="minor">`) when it is that font.
   */
  constructor(
    private readonly table: StyleTable,
    private readonly minorFont = 'Calibri',
  ) {
    this.fonts = new Interned(fontXml(DEFAULT_STYLE, DEFAULT_STYLE.fontName === minorFont));
    this.xfs = new Interned(el('xf', { numFmtId: 0, fontId: 0, fillId: 0, borderId: 0, xfId: 0 }));
  }

  /** The `cellXfs` index a model style id is written as. */
  xfOf = (styleId: number | undefined): number => {
    if (!styleId) return 0;
    let xf = this.xfIds.get(styleId);
    if (xf === undefined) {
      xf = this.xfs.indexOf(this.xfXml(getStyle(this.table, styleId)));
      this.xfIds.set(styleId, xf);
    }
    return xf;
  };

  /** Adds a differential format (a whole `<dxf>`) and returns its index. */
  addDxf = (markup: string): number => this.dxfs.push(markup) - 1;

  /** The `numFmtId` a format code is written as, adding custom codes to `numFmts`. */
  numFmtId = (code: string): number => {
    const builtin = builtinFormatId(code);
    if (builtin !== undefined) return builtin;
    let id = this.numFmts.get(code);
    if (id === undefined) {
      id = FIRST_CUSTOM_FORMAT_ID + this.numFmts.size;
      this.numFmts.set(code, id);
    }
    return id;
  };

  private xfXml(style: CellStyle): string {
    const font = fontXml(style, style.fontName === this.minorFont);
    const numFmtId = this.numFmtId(style.numFmt);
    const fontId = this.fonts.indexOf(font);
    const fillId = this.fills.indexOf(fillXml(style));
    const borderId = this.borders.indexOf(borderXml(style));
    const alignment = alignmentXml(style);
    const protection = protectionXml(style);
    return el(
      'xf',
      {
        numFmtId,
        fontId,
        fillId,
        borderId,
        xfId: 0,
        applyNumberFormat: numFmtId ? 1 : undefined,
        applyFont: fontId ? 1 : undefined,
        applyFill: fillId ? 1 : undefined,
        applyBorder: borderId ? 1 : undefined,
        applyAlignment: alignment ? 1 : undefined,
        applyProtection: protection ? 1 : undefined,
      },
      alignment,
      protection,
    );
  }

  part(): string {
    const list = (name: string, items: string[]) => el(name, { count: items.length }, items);
    const numFmts = [...this.numFmts].map(([code, id]) =>
      el('numFmt', { numFmtId: id, formatCode: code }),
    );
    return part(
      el(
        'styleSheet',
        { xmlns: NS.main },
        numFmts.length > 0 && list('numFmts', numFmts),
        list('fonts', this.fonts.list),
        list('fills', this.fills.list),
        list('borders', this.borders.list),
        list('cellStyleXfs', [el('xf', { numFmtId: 0, fontId: 0, fillId: 0, borderId: 0 })]),
        list('cellXfs', this.xfs.list),
        list('cellStyles', [el('cellStyle', { name: 'Normal', xfId: 0, builtinId: 0 })]),
        list('dxfs', this.dxfs),
        el('tableStyles', {
          count: 0,
          defaultTableStyle: 'TableStyleMedium2',
          defaultPivotStyle: 'PivotStyleLight16',
        }),
      ),
    );
  }
}
