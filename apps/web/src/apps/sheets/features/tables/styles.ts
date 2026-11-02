import type { OfficeTheme } from '@/components/office/theme';

import type { BorderEdge, BorderStyle, CellStyle, Color } from '../../shared/model/styles';
import { tableDataRange, type Table } from '../../shared/model/table';

import { PRESET_TABLE_STYLES } from './styleData';

/** The parts of a table a table style formats, as `tableStyleElement` types. */
export type TableStyleElementType =
  | 'wholeTable'
  | 'headerRow'
  | 'totalRow'
  | 'firstColumn'
  | 'lastColumn'
  | 'firstRowStripe'
  | 'secondRowStripe'
  | 'firstColumnStripe'
  | 'secondColumnStripe';

/** One element's formatting: borders on its outer edges and inside lines. */
export interface TableStyleElement {
  bold?: boolean;
  fontColor?: Color;
  fill?: Color;
  left?: BorderEdge;
  right?: BorderEdge;
  top?: BorderEdge;
  bottom?: BorderEdge;
  horizontal?: BorderEdge;
  vertical?: BorderEdge;
}

export type TableStyleDefinition = Partial<Record<TableStyleElementType, TableStyleElement>>;

/** The Format as Table gallery's sections, each style's name and its place. */
export const TABLE_STYLE_GROUPS: readonly {
  label: 'Light' | 'Medium' | 'Dark';
  names: string[];
}[] = (
  [
    ['Light', 21],
    ['Medium', 28],
    ['Dark', 11],
  ] as const
).map(([label, count]) => ({
  label,
  names: Array.from({ length: count }, (_, i) => `TableStyle${label}${String(i + 1)}`),
}));

/** "Light 1", "Medium 2"…: how the gallery's tooltips name a built-in style. */
export function tableStyleLabel(name: string): string {
  const match = /^TableStyle(Light|Medium|Dark)(\d+)$/.exec(name);
  return match ? `${match[1] ?? ''} ${match[2] ?? ''}` : name;
}

const LINES: Record<string, BorderStyle> = { s: 'thin', m: 'medium', d: 'double', k: 'thick' };
const SIDES = {
  L: 'left',
  R: 'right',
  T: 'top',
  B: 'bottom',
  H: 'horizontal',
  V: 'vertical',
} as const;

function parseColor(text: string): Color {
  const [theme, tint] = text.split('~');
  const color: Color = { theme: Number(theme) };
  if (tint !== undefined) color.tint = Number(tint);
  return color;
}

function parseElement(props: string): TableStyleElement {
  const element: TableStyleElement = {};
  for (const prop of props.split(' ').filter(Boolean)) {
    const kind = prop.charAt(0);
    if (prop === 'b') element.bold = true;
    else if (kind === 'c') element.fontColor = parseColor(prop.slice(1));
    else if (kind === 'f') element.fill = parseColor(prop.slice(1));
    else if (kind in SIDES)
      element[SIDES[kind as keyof typeof SIDES]] = {
        style: LINES[prop.charAt(1)] ?? 'thin',
        color: parseColor(prop.slice(2)),
      };
  }
  return element;
}

const cache = new Map<string, TableStyleDefinition>();

/** A built-in table style's elements, as Excel defines them; undefined for an unknown name. */
export function tableStyleDefinition(name: string): TableStyleDefinition | undefined {
  const hit = cache.get(name);
  if (hit) return hit;
  const text = PRESET_TABLE_STYLES[name];
  if (text === undefined) return undefined;
  const definition: TableStyleDefinition = {};
  for (const part of text.split(';')) {
    const [type, props] = part.split(':');
    definition[type as TableStyleElementType] = parseElement(props ?? '');
  }
  cache.set(name, definition);
  return definition;
}

interface Box {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

/** The style overlay a table style gives one cell. */
export type TableCellFormat = Partial<
  Pick<
    CellStyle,
    'bold' | 'fontColor' | 'fill' | 'borderTop' | 'borderBottom' | 'borderLeft' | 'borderRight'
  >
>;

function apply(
  out: TableCellFormat,
  element: TableStyleElement | undefined,
  box: Box,
  row: number,
  col: number,
) {
  if (!element) return;
  if (element.bold) out.bold = true;
  if (element.fontColor) out.fontColor = element.fontColor;
  if (element.fill) out.fill = { pattern: 'solid', color: element.fill };
  const edge = (outer: boolean, side?: BorderEdge, inner?: BorderEdge) => (outer ? side : inner);
  const top = edge(row === box.top, element.top, element.horizontal);
  const bottom = edge(row === box.bottom, element.bottom, element.horizontal);
  const left = edge(col === box.left, element.left, element.vertical);
  const right = edge(col === box.right, element.right, element.vertical);
  if (top) out.borderTop = top;
  if (bottom) out.borderBottom = bottom;
  if (left) out.borderLeft = left;
  if (right) out.borderRight = right;
}

/**
 * How `table`'s style formats the cell at (`row`, `col`): the elements
 * that cover it laid on in Excel's order (whole table, column stripes,
 * row stripes, last column, first column, header row, total row), each
 * element's edges drawn on its outer cells and its inside lines between.
 * Colours stay theme colours unless `theme` is given to resolve them to
 * `#RRGGBB`. The cell's own formatting goes on top of this.
 */
export function tableCellFormat(
  table: Table,
  row: number,
  col: number,
  theme?: OfficeTheme,
): TableCellFormat {
  const { range, style } = table;
  const out: TableCellFormat = {};
  const definition = style.name ? tableStyleDefinition(style.name) : undefined;
  if (!definition || row < range.top || row > range.bottom || col < range.left || col > range.right)
    return out;
  const data = tableDataRange(table);
  apply(out, definition.wholeTable, range, row, col);
  const inData = data !== undefined && row >= data.top && row <= data.bottom;
  if (style.bandedColumns && inData) {
    const band = (col - range.left) % 2 === 0;
    const element = band ? definition.firstColumnStripe : definition.secondColumnStripe;
    apply(out, element, { ...data, left: col, right: col }, row, col);
  }
  if (style.bandedRows && inData) {
    const band = (row - data.top) % 2 === 0;
    const element = band ? definition.firstRowStripe : definition.secondRowStripe;
    apply(out, element, { ...data, top: row, bottom: row }, row, col);
  }
  const column = { ...range, left: col, right: col };
  if (style.lastColumn && col === range.right) apply(out, definition.lastColumn, column, row, col);
  if (style.firstColumn && col === range.left) apply(out, definition.firstColumn, column, row, col);
  if (table.headerRow && row === range.top)
    apply(out, definition.headerRow, { ...range, bottom: row }, row, col);
  if (table.totalsRow && row === range.bottom)
    apply(out, definition.totalRow, { ...range, top: row }, row, col);
  return theme ? resolveFormat(out, theme) : out;
}

/**
 * What Convert to Range gives a cell so it keeps the look `table` lent
 * it: the table's format wherever the cell has none of its own, as the
 * grid draws it. Theme colours stay theme colours.
 */
export function bakedFormat(
  table: Table,
  row: number,
  col: number,
  style: Readonly<CellStyle>,
): Partial<CellStyle> {
  const format = tableCellFormat(table, row, col);
  const out: Partial<CellStyle> = {};
  if (format.fill && !style.fill) out.fill = format.fill;
  if (format.fontColor && style.fontColor === null) out.fontColor = format.fontColor;
  if (format.bold && !style.bold) out.bold = true;
  for (const edge of ['borderTop', 'borderBottom', 'borderLeft', 'borderRight'] as const) {
    const border = format[edge];
    if (border && !style[edge]) out[edge] = border;
  }
  return out;
}

function resolveFormat(format: TableCellFormat, theme: OfficeTheme): TableCellFormat {
  const out = { ...format };
  if (out.fontColor) out.fontColor = resolveColor(out.fontColor, theme);
  if (out.fill) out.fill = { ...out.fill, color: resolveColor(out.fill.color, theme) };
  for (const key of ['borderTop', 'borderBottom', 'borderLeft', 'borderRight'] as const) {
    const edge = out[key];
    if (edge) out[key] = { ...edge, color: resolveColor(edge.color, theme) };
  }
  return out;
}

const THEME_SLOTS = [
  'lt1',
  'dk1',
  'lt2',
  'dk2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
] as const;

/**
 * A colour as `#RRGGBB` against `theme`: theme indices in `.xlsx` order
 * (light 1 first), tinted in HSL lightness as Excel tints them (to within
 * a shade: Excel rounds in whole HLS steps).
 */
export function resolveColor(color: Color, theme: OfficeTheme): string {
  if (typeof color === 'string') return color.startsWith('#') ? color : `#${color}`;
  const slot = THEME_SLOTS[color.theme];
  const base = slot ? theme.colors[slot] : '#000000';
  return color.tint ? tint(base, color.tint) : base;
}

function tint(hex: string, amount: number): string {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  h = (h + 6) % 6;
  l = amount < 0 ? l * (1 + amount) : l * (1 - amount) + amount;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = l - c / 2;
  const sector = Math.floor(h);
  const [r1, g1, b1] = (
    [
      [c, x, 0],
      [x, c, 0],
      [0, c, x],
      [0, x, c],
      [x, 0, c],
      [c, 0, x],
    ] as const
  )[sector] ?? [0, 0, 0];
  const hex2 = (v: number) =>
    Math.max(0, Math.min(255, Math.round((v + m) * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${hex2(r1)}${hex2(g1)}${hex2(b1)}`.toUpperCase();
}
