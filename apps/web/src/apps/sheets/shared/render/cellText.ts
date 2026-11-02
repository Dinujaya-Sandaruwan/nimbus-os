import type { CellLook } from '../grid/contracts';
import type { Cell } from '../model/cells';
import { pxToChars, type Sheet } from '../model/sheet';
import type { CellStyle } from '../model/styles';
import type { DateSystem } from '../format/dates';
import { formatValue } from '../format/numberFormat';

import { cssColor } from './colors';
import { autoTextColor, cssFont, textDecoration } from './cellCss';
import { measureText } from './measure';

/**
 * A cell's value as it draws: the text its number format makes of it,
 * the font and colour, and where it lines up. Numbers too wide for their
 * column show as #####, as Excel's do.
 */
export interface CellText {
  text: string;
  font: string;
  color: string;
  decoration?: string;
  /** Points, before zooming, for AutoFit and row heights. */
  fontSize: number;
  /** Distributed spreads every line, the last too, across the cell. */
  align: 'left' | 'center' | 'right' | 'justify' | 'distributed';
  vAlign: 'top' | 'center' | 'bottom';
  wrap: boolean;
  /** Pixels added on the aligned side by the indent. */
  indent: number;
  /** Degrees counter-clockwise; 255 stacks letters vertically. */
  rotation: number;
  /** The text's width in pixels on one line. */
  width: number;
  /** Text that may run into empty cells beside it. */
  overflows: boolean;
  /** Vertical position: superscript or subscript. */
  vertAlign: CellStyle['vertAlign'];
  /** Right-to-left text, set so or (Context) starting with a right-to-left letter. */
  rtl: boolean;
}

/** Padding either side of a cell's text, in pixels at `scale`. */
export const textPad = (scale: number): number => Math.round(2 * scale) + 1;

// A first strong letter from a right-to-left script: Hebrew, Arabic, Syriac, Thaana, NKo.
const RTL_START = /^[^A-Za-z\u00C0-\u024F\u0370-\u058F]*[\u0590-\u07FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

/** Pixels per indent level at 100%, about three digits. */
const INDENT = 9;

/** Excel's alignment for a style and its value's General alignment. */
function alignOf(
  style: Readonly<CellStyle>,
  general: 'left' | 'center' | 'right',
): CellText['align'] | 'fill' {
  switch (style.hAlign) {
    case 'left':
    case 'center':
    case 'right':
    case 'justify':
    case 'fill':
    case 'distributed':
      return style.hAlign;
    case 'centerContinuous':
      return 'center';
    default:
      return general;
  }
}

/** Repeats a run of `unit` to fill `room` pixels, at least once. */
const repeatTo = (unit: string, room: number, font: string) =>
  unit.repeat(Math.max(1, Math.floor(room / Math.max(1, measureText(unit, font)))));

/**
 * What a cell shows under Show Formulas: its formula as text, left-aligned
 * and without its number format. A cell whose formula Hidden keeps out of
 * sight on a protected sheet stays showing its result. Other cells are as
 * they are.
 */
export function formulaShown(
  sheet: Sheet,
  cell: Cell | undefined,
  style: Readonly<CellStyle>,
): [Cell | undefined, Readonly<CellStyle>] {
  if (!sheet.showFormulas || cell?.formula === undefined) return [cell, style];
  if (sheet.protection && style.hidden) return [cell, style];
  return [
    { ...cell, value: `=${cell.formula}` },
    { ...style, numFmt: 'General', hAlign: 'left', wrap: false },
  ];
}

/**
 * What a cell draws, in a cell `width` pixels wide at `scale`; null when it
 * shows nothing. `fill` is the cell's background, for Automatic's colour.
 */
export function cellText(
  cell: Cell | undefined,
  style: Readonly<CellStyle>,
  look: CellLook | null,
  width: number,
  scale: number,
  dateSystem: DateSystem,
  fill: string | undefined,
): CellText | null {
  const value = cell?.value ?? null;
  if (value === null || value === '' || look?.hideValue) return null;
  const face = {
    fontName: style.fontName,
    fontSize: style.vertAlign === 'baseline' ? style.fontSize : style.fontSize * 0.75,
    bold: look?.bold ?? style.bold,
    italic: look?.italic ?? style.italic,
  };
  let font = cssFont(face, scale);
  const pad = textPad(scale);
  const room = Math.max(0, width - 2 * pad);
  const formatted = formatValue(value, look?.numFmt ?? style.numFmt, {
    dateSystem,
    width: pxToChars(width / scale),
  });
  const rtl =
    style.readingOrder === 'rtl' ||
    (style.readingOrder === 'context' && RTL_START.test(formatted.text));
  // General text lines up with the direction it reads in.
  const align = alignOf(style, rtl && formatted.align === 'left' ? 'right' : formatted.align);
  let text = formatted.text;
  let overflows = typeof value === 'string' && !style.wrap && !style.shrink && style.rotation === 0;
  if (formatted.overflow) {
    text = repeatTo('#', room, font);
    overflows = false;
  } else if (formatted.fill) {
    const before = text.slice(0, formatted.fill.at);
    const after = text.slice(formatted.fill.at + 1);
    const used = measureText(before + after, font);
    const unit = measureText(formatted.fill.char, font) || 1;
    text =
      before + formatted.fill.char.repeat(Math.max(0, Math.floor((room - used) / unit))) + after;
    overflows = false;
  } else if (align === 'fill') {
    text = repeatTo(text, room, font);
    overflows = false;
  } else if (typeof value === 'number' && style.rotation === 0 && !style.shrink) {
    if (measureText(text, font) > room) text = repeatTo('#', room, font);
  } else if (style.shrink && !style.wrap) {
    // Shrink to Fit: the font gets smaller until the text fits on one line.
    const natural = measureText(text, font);
    if (natural > room && room > 0)
      font = cssFont({ ...face, fontSize: (face.fontSize * room) / natural }, scale);
  }
  const underline = look?.underline;
  const strike = look?.strike;
  const decoration = textDecoration({
    underline: underline === undefined ? style.underline : underline ? 'single' : 'none',
    strike: strike ?? style.strike,
  });
  return {
    text,
    font,
    color: look?.color ?? formatted.color ?? cssColor(style.fontColor) ?? autoTextColor(fill),
    decoration,
    fontSize: style.fontSize,
    align: align === 'fill' ? 'left' : align,
    vAlign:
      style.vAlign === 'top' || style.vAlign === 'justify'
        ? 'top'
        : style.vAlign === 'bottom'
          ? 'bottom'
          : 'center',
    // Excel wraps justified and distributed text, either way.
    wrap:
      style.wrap ||
      style.hAlign === 'justify' ||
      style.hAlign === 'distributed' ||
      style.vAlign === 'justify' ||
      style.vAlign === 'distributed',
    indent: style.indent * INDENT * scale,
    rotation: style.rotation,
    width: measureText(text, font),
    overflows: overflows && (align === 'left' || align === 'right' || align === 'center'),
    vertAlign: style.vertAlign,
    rtl,
  };
}
