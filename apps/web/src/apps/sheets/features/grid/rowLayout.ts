import type { CellDecorator, CellLook } from '../../shared/grid/contracts';
import type { SheetAxes } from '../../shared/layout/axes';
import type { RangeRef } from '../../shared/model/address';
import { hasContent, type Cell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import {
  getStyle,
  type BorderEdge,
  type CellStyle,
  type StyleTable,
} from '../../shared/model/styles';
import type { DateSystem } from '../../shared/format/dates';
import { borderLine, fillColor, type BorderLine } from '../../shared/render/cellCss';
import { cellText, formulaShown, textPad, type CellText } from '../../shared/render/cellText';
import { fillBackground } from '../../shared/render/fillCss';

/**
 * What one row of the grid draws, worked out without React so it can be
 * tested: fills, the white that hides gridlines under text running into
 * empty neighbours, text, data bars and icons, and borders. Positions are
 * in pixels from the left of the chunk being drawn (`baseX`) and from the
 * top of the row.
 */

export interface FillItem {
  kind: 'fill';
  key: string;
  left: number;
  width: number;
  color: string;
  /** What draws: the colour, or a pattern or gradient over it. */
  background?: string;
}

/** Covers the gridline at `left`, under text running across it. */
export interface MaskItem {
  kind: 'mask';
  key: string;
  left: number;
}

export interface TextItem {
  kind: 'text';
  key: string;
  /** The box text is clipped to: the cell, widened over the neighbours it runs into. */
  clipLeft: number;
  clipWidth: number;
  /** The cell, from the clip's left. */
  cellLeft: number;
  cellWidth: number;
  text: CellText;
  pad: number;
}

export interface BarItem {
  kind: 'bar';
  key: string;
  left: number;
  width: number;
  bar: NonNullable<CellLook['bar']>;
}

export interface IconItem {
  kind: 'icon';
  key: string;
  left: number;
  width: number;
  icon: NonNullable<CellLook['icon']>;
}

export interface BorderItem {
  kind: 'border';
  key: string;
  /** A horizontal or vertical line's box. */
  left: number;
  top: number;
  width: number;
  height: number;
  line: BorderLine;
  side: 'top' | 'bottom' | 'left' | 'right';
}

export interface DiagonalItem {
  kind: 'diagonal';
  key: string;
  left: number;
  width: number;
  up: BorderLine | null;
  down: BorderLine | null;
}

export type RowItem =
  FillItem | MaskItem | TextItem | BarItem | IconItem | BorderItem | DiagonalItem;

export interface RowInput {
  sheet: Sheet;
  styles: StyleTable;
  axes: SheetAxes;
  row: number;
  scale: number;
  /** The columns drawn. */
  colFrom: number;
  colTo: number;
  /** The sheet pixel positions are measured from. */
  baseX: number;
  dateSystem: DateSystem;
  decorators: readonly CellDecorator[];
}

/** How far text may look for room beside its cell, in columns. */
const OVERFLOW_REACH = 256;

/** The merged areas touching a row. */
export const mergesInRow = (sheet: Sheet, row: number): RangeRef[] =>
  sheet.merges.filter((merge) => merge.top <= row && merge.bottom >= row);

const inMerge = (merges: readonly RangeRef[], col: number) =>
  merges.some((merge) => merge.left <= col && merge.right >= col);

/** The combined look of every decorator for a cell, later ones winning. */
export function lookOf(
  decorators: readonly CellDecorator[],
  sheet: Sheet,
  row: number,
  col: number,
  cell: Cell | undefined,
  style: Readonly<CellStyle>,
): CellLook | null {
  let look = null as CellLook | null;
  for (const decorator of decorators) {
    const next = decorator.look({ sheet, row, col, cell, style });
    if (next) look = look ? { ...look, ...next } : next;
  }
  return look;
}

/** The lines of a cell's borders, for a cell `width` by `height` at `left`. */
export function bordersOf(
  key: string,
  edges: Partial<Record<BorderItem['side'], BorderEdge | null>>,
  left: number,
  width: number,
  height: number,
  scale: number,
): BorderItem[] {
  const items: BorderItem[] = [];
  const at = (pixel: number, line: BorderLine) => pixel - Math.floor((line.width - 1) / 2);
  for (const side of ['top', 'bottom', 'left', 'right'] as const) {
    const edge = edges[side];
    if (!edge) continue;
    const line = borderLine(edge, scale);
    const horizontal = side === 'top' || side === 'bottom';
    items.push({
      kind: 'border',
      key: `${key}${side}`,
      side,
      line,
      left: horizontal ? left - 1 : at(side === 'left' ? left - 1 : left + width - 1, line),
      top: horizontal ? at(side === 'top' ? -1 : height - 1, line) : -1,
      width: horizontal ? width + 1 : line.width,
      height: horizontal ? line.width : height + 1,
    });
  }
  return items;
}

/** What one row draws. */
export function layoutRow(input: RowInput): RowItem[] {
  const { sheet, styles, axes, row, scale, colFrom, colTo, baseX, dateSystem, decorators } = input;
  const height = axes.rows.size(row);
  if (height <= 0) return [];
  const cells = sheet.cells.get(row);
  const merges = mergesInRow(sheet, row);
  const rowStyle = sheet.rowStyles.get(row);
  const x = (col: number) => axes.cols.offset(col) - baseX;
  const items: RowItem[] = [];
  const fills = new Map<number, string>();
  const looks = new Map<number, CellLook | null>();

  const styleAt = (col: number, cell: Cell | undefined) =>
    getStyle(styles, cell?.style ?? rowStyle ?? sheet.colStyles.get(col) ?? 0);
  const filled = (col: number) => {
    if (fills.has(col)) return fills.get(col);
    if (col >= colFrom && col <= colTo) return undefined;
    const cell = cells?.get(col);
    const style = styleAt(col, cell);
    const look = decorators.length ? lookOf(decorators, sheet, row, col, cell, style) : null;
    return look?.fill ?? fillColor(style.fill);
  };
  const blocks = (col: number) => hasContent(cells?.get(col)) || inMerge(merges, col);

  // Fills, borders, bars and icons, column by column.
  for (let col = colFrom; col <= colTo; col++) {
    const width = axes.cols.size(col);
    if (width <= 0 || inMerge(merges, col)) continue;
    const cell = cells?.get(col);
    const style = styleAt(col, cell);
    const look = decorators.length ? lookOf(decorators, sheet, row, col, cell, style) : null;
    looks.set(col, look);
    const left = x(col);
    const fill = look?.fill ?? fillColor(style.fill);
    if (fill) {
      fills.set(col, fill);
      items.push({
        kind: 'fill',
        key: `f${col}`,
        left: left - 1,
        width: width + 1,
        color: fill,
        background: look?.fill ? undefined : fillBackground(style.fill, scale),
      });
    }
    if (look?.bar) items.push({ kind: 'bar', key: `b${col}`, left, width, bar: look.bar });
    if (look?.icon) items.push({ kind: 'icon', key: `i${col}`, left, width, icon: look.icon });
    const edges = {
      top: look?.borders?.top ?? style.borderTop,
      bottom: look?.borders?.bottom ?? style.borderBottom,
      left: look?.borders?.left ?? style.borderLeft,
      right: look?.borders?.right ?? style.borderRight,
    };
    items.push(...bordersOf(`e${col}`, edges, left, width, height, scale));
    if (style.borderDiagonalUp || style.borderDiagonalDown)
      items.push({
        kind: 'diagonal',
        key: `d${col}`,
        left,
        width,
        up: style.borderDiagonalUp ? borderLine(style.borderDiagonalUp, scale) : null,
        down: style.borderDiagonalDown ? borderLine(style.borderDiagonalDown, scale) : null,
      });
  }

  if (!cells) return items;

  // Text: the cells drawn, and the nearest one either side, whose text may run in.
  const pad = textPad(scale);
  let before = -1;
  let after = Infinity;
  const texts: number[] = [];
  for (const [col, cell] of cells) {
    if (!hasContent(cell)) continue;
    if (col < colFrom) before = Math.max(before, col);
    else if (col > colTo) after = Math.min(after, col);
    else texts.push(col);
  }
  if (before >= 0) texts.push(before);
  if (after !== Infinity) texts.push(after);

  for (const col of texts) {
    const width = axes.cols.size(col);
    if (width <= 0 || inMerge(merges, col)) continue;
    const cell = cells.get(col);
    const style = styleAt(col, cell);
    const look = looks.has(col)
      ? (looks.get(col) ?? null)
      : decorators.length
        ? lookOf(decorators, sheet, row, col, cell, style)
        : null;
    // Center Across Selection: the empty cells to the right set the same way join in.
    let span = width;
    let last = col;
    if (style.hAlign === 'centerContinuous')
      for (let c = col + 1; c < axes.cols.count && c <= col + OVERFLOW_REACH; c++) {
        if (blocks(c) || styleAt(c, cells.get(c)).hAlign !== 'centerContinuous') break;
        span += axes.cols.size(c);
        last = c;
      }
    const [shown, shownStyle] = formulaShown(sheet, cell, style);
    const text = cellText(shown, shownStyle, look, span, scale, dateSystem, filled(col));
    if (!text) continue;
    const left = x(col);
    let clipLeft = left;
    let clipRight = left + span;
    if (text.overflows) {
      const need = text.width + 2 * pad + text.indent - span;
      if (need > 0) {
        const wantLeft = text.align === 'right' ? need : text.align === 'center' ? need / 2 : 0;
        const wantRight = text.align === 'left' ? need : text.align === 'center' ? need / 2 : 0;
        let reach = 0;
        for (
          let c = last + 1;
          reach < wantRight && c < axes.cols.count && c <= col + OVERFLOW_REACH;
          c++
        ) {
          if (blocks(c)) break;
          reach += axes.cols.size(c);
        }
        clipRight += Math.min(reach, wantRight);
        reach = 0;
        for (let c = col - 1; reach < wantLeft && c >= 0 && c >= col - OVERFLOW_REACH; c--) {
          if (blocks(c)) break;
          reach += axes.cols.size(c);
        }
        clipLeft -= Math.min(reach, wantLeft);
      }
    }
    if (clipRight - clipLeft > width) {
      // The gridlines the text crosses, where no fill already hides them.
      const middle = left + span / 2;
      const half = text.width / 2 + pad;
      const from = text.align === 'center' ? Math.max(clipLeft, middle - half) : clipLeft;
      const to = text.align === 'center' ? Math.min(clipRight, middle + half) : clipRight;
      for (let c = axes.cols.indexAt(from + baseX); c <= colTo + 1; c++) {
        const boundary = x(c);
        if (boundary > to) break;
        if (boundary <= from || boundary >= to) continue;
        if (filled(c - 1) === undefined && filled(c) === undefined)
          items.push({ kind: 'mask', key: `m${col}:${c}`, left: boundary - 1 });
      }
    }
    if (clipRight < x(colFrom) || clipLeft > x(colTo + 1)) continue;
    items.push({
      kind: 'text',
      key: `t${col}`,
      clipLeft,
      clipWidth: clipRight - clipLeft,
      cellLeft: left - clipLeft,
      cellWidth: span,
      text,
      pad,
    });
  }
  return items;
}
