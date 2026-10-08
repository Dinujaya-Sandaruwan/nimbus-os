/**
 * Cell styles, interned in a workbook-wide table as `.xlsx` does with
 * `cellXfs`: a cell keeps only the number of its style, and cells that look
 * alike share one. Style 0 is Excel's Normal style: Calibri 11, General.
 *
 * A style is flat, so a change is `{ ...style, bold: true }`. To add a
 * property, give it a default in DEFAULT_STYLE; interning picks it up.
 */

/** A colour: `#RRGGBB`, or a theme colour (0-based, as in `.xlsx`) lightened or darkened by `tint` (-1 to 1). */
export type Color = string | { theme: number; tint?: number };

/** Excel's line styles for cell borders. */
export type BorderStyle =
  | 'thin'
  | 'medium'
  | 'thick'
  | 'hair'
  | 'dotted'
  | 'dashed'
  | 'double'
  | 'mediumDashed'
  | 'dashDot'
  | 'mediumDashDot'
  | 'dashDotDot'
  | 'mediumDashDotDot'
  | 'slantDashDot';

export interface BorderEdge {
  style: BorderStyle;
  color: Color;
}

/** Excel's fill patterns; `solid` fills with `color` alone. */
export type FillPattern =
  | 'solid'
  | 'darkGray'
  | 'mediumGray'
  | 'lightGray'
  | 'gray125'
  | 'gray0625'
  | 'darkHorizontal'
  | 'darkVertical'
  | 'darkDown'
  | 'darkUp'
  | 'darkGrid'
  | 'darkTrellis'
  | 'lightHorizontal'
  | 'lightVertical'
  | 'lightDown'
  | 'lightUp'
  | 'lightGrid'
  | 'lightTrellis';

/** One colour of a gradient, at `position` from 0 (start) to 1 (end). */
export interface GradientStop {
  position: number;
  color: Color;
}

/**
 * A gradient fill, as Format Cells' Fill Effects makes one. A linear
 * gradient runs at `degree` clockwise from left-to-right; a path gradient
 * spreads out from the rectangle `left`/`right`/`top`/`bottom` (fractions
 * of the cell) to its edges.
 */
export interface Gradient {
  type: 'linear' | 'path';
  degree: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  stops: GradientStop[];
}

export interface Fill {
  pattern: FillPattern;
  /** The background colour. */
  color: Color;
  /** The colour the pattern is drawn in, for patterns other than solid. */
  patternColor?: Color;
  /**
   * A gradient drawn instead of the pattern. `pattern` is then `solid` and
   * `color` the first stop's, so code that knows only colours still sees one.
   */
  gradient?: Gradient;
}

export type Underline = 'none' | 'single' | 'double' | 'singleAccounting' | 'doubleAccounting';

export type HorizontalAlign =
  'general' | 'left' | 'center' | 'right' | 'fill' | 'justify' | 'centerContinuous' | 'distributed';

export type VerticalAlign = 'top' | 'center' | 'bottom' | 'justify' | 'distributed';

/** Everything Format Cells sets on a cell. */
export interface CellStyle {
  fontName: string;
  /** Points. */
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: Underline;
  strike: boolean;
  /** Null is Automatic (black, or white on dark fills as Excel draws it). */
  fontColor: Color | null;
  vertAlign: 'baseline' | 'superscript' | 'subscript';
  fill: Fill | null;
  borderTop: BorderEdge | null;
  borderBottom: BorderEdge | null;
  borderLeft: BorderEdge | null;
  borderRight: BorderEdge | null;
  /** The line from bottom-left to top-right. */
  borderDiagonalUp: BorderEdge | null;
  /** The line from top-left to bottom-right. */
  borderDiagonalDown: BorderEdge | null;
  hAlign: HorizontalAlign;
  vAlign: VerticalAlign;
  wrap: boolean;
  /** Indent level; each is about three characters wide. */
  indent: number;
  /** Degrees, -90 to 90, or 255 for text stacked vertically. */
  rotation: number;
  shrink: boolean;
  /** Text direction: Context follows the text's first strong letter. */
  readingOrder: 'context' | 'ltr' | 'rtl';
  /** Number format code, as `#,##0.00` or `General`. */
  numFmt: string;
  locked: boolean;
  /** Hides the formula when the sheet is protected. */
  hidden: boolean;
}

/** Excel's Normal style. */
export const DEFAULT_STYLE: Readonly<CellStyle> = Object.freeze({
  fontName: 'Calibri',
  fontSize: 11,
  bold: false,
  italic: false,
  underline: 'none',
  strike: false,
  fontColor: null,
  vertAlign: 'baseline',
  fill: null,
  borderTop: null,
  borderBottom: null,
  borderLeft: null,
  borderRight: null,
  borderDiagonalUp: null,
  borderDiagonalDown: null,
  hAlign: 'general',
  vAlign: 'bottom',
  wrap: false,
  indent: 0,
  rotation: 0,
  shrink: false,
  readingOrder: 'context',
  numFmt: 'General',
  locked: true,
  hidden: false,
});

/** The workbook's styles: `styles[id]`, and the id of each style's key. */
export interface StyleTable {
  styles: Readonly<CellStyle>[];
  ids: Map<string, number>;
}

/** A table holding only the Normal style, as id 0. */
export function createStyleTable(): StyleTable {
  return { styles: [DEFAULT_STYLE], ids: new Map([[styleKey(DEFAULT_STYLE), 0]]) };
}

// JSON with object keys sorted, so equal styles have equal keys however
// they were built.
function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`;
}

function styleKey(style: Readonly<CellStyle>): string {
  return stableJson(style);
}

/** The id of `style`, adding it to the table if no cell uses it yet. */
export function styleId(table: StyleTable, style: Readonly<CellStyle>): number {
  const key = styleKey(style);
  let id = table.ids.get(key);
  if (id === undefined) {
    id = table.styles.length;
    table.styles.push(Object.freeze({ ...style }));
    table.ids.set(key, id);
  }
  return id;
}

/** The style with id `id`; Normal for no id or an unknown one. */
export function getStyle(table: StyleTable, id: number | undefined): Readonly<CellStyle> {
  return (id === undefined ? undefined : table.styles[id]) ?? DEFAULT_STYLE;
}

/** The id of style `id` with `patch` applied, as Bold on a selection does. */
export function patchStyle(
  table: StyleTable,
  id: number | undefined,
  patch: Partial<CellStyle>,
): number {
  return styleId(table, { ...getStyle(table, id), ...patch });
}
