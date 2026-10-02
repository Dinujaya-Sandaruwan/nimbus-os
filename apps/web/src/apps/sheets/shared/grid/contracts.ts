import type { ComponentType, ReactNode } from 'react';

import type { SheetAxes } from '../layout/axes';
import type { RangeRef } from '../model/address';
import type { Cell } from '../model/cells';
import type { Sheet } from '../model/sheet';
import type { BorderEdge, CellStyle } from '../model/styles';

/**
 * What features plug into the grid (features/grid) without importing it:
 * decorators that change how cells look, as conditional formatting and
 * data bars do, and overlays drawn over the cells, as charts, pictures,
 * comments and the formula's coloured references are. The app hands them
 * to the grid; see app/Workspace.tsx.
 */

/** A rectangle in a pane's pixels. */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * One of the grid's panes: the whole sheet area, or with frozen panes one
 * of up to four. Positions are in the pane's own pixels, its top-left
 * corner being 0,0, so anything drawn with them scrolls with the cells.
 */
export interface PaneGeometry {
  sheet: Sheet;
  axes: SheetAxes;
  /** The zoom as a fraction. */
  scale: number;
  /** The rows and columns this pane can show, first to last. */
  rows: { first: number; last: number };
  cols: { first: number; last: number };
  /** Where a column or row starts in the pane. */
  x: (col: number) => number;
  y: (row: number) => number;
  /** Where a range sits in the pane; it may lie partly or wholly outside it. */
  rect: (range: RangeRef) => Rect;
  /** The pane's size in pixels. */
  width: number;
  height: number;
}

/** A cell being drawn, as decorators see it. */
export interface CellContext {
  sheet: Sheet;
  row: number;
  col: number;
  /** Undefined for a cell holding nothing. */
  cell: Cell | undefined;
  style: Readonly<CellStyle>;
}

/** How a decorator changes a cell's look; anything left out stays as the style has it. */
export interface CellLook {
  /** A CSS background colour. */
  fill?: string;
  /** A CSS text colour. */
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  numFmt?: string;
  borders?: Partial<Record<'top' | 'bottom' | 'left' | 'right', BorderEdge>>;
  /** A bar across part of the cell, as a data bar: `start` and `end` are fractions of its width. */
  bar?: { start: number; end: number; color: string; gradient?: boolean; border?: string };
  /** Drawn at the cell's left, as an icon set's icon. */
  icon?: ReactNode;
  /** Shows only the bar or icon, as "Show Bar Only" does. */
  hideValue?: boolean;
}

export interface CellDecorator {
  /** The look for a cell, or null to leave it be. Called for every cell drawn, so keep it quick. */
  look: (context: CellContext) => CellLook | null;
  /**
   * Whether a row's looks can change when other cells do, as a rule
   * comparing with an average can. Such rows are drawn again on every
   * change to the workbook rather than only when the row itself changes.
   */
  volatile?: (sheet: Sheet, row: number) => boolean;
}

/** Drawn in every pane over the cells, as charts and pictures are. */
export type GridOverlay = ComponentType<{ pane: PaneGeometry }>;

/**
 * The whole grid's geometry, handed to what the grid draws over itself
 * (its `children`), as the cell editor is. Positions are in the grid's
 * own pixels, the column and row headers included.
 */
export interface GridGeometry {
  /** The zoom as a fraction. */
  scale: number;
  /** The cell area, right of the row numbers and below the column letters. */
  cells: Rect;
  /** Where a range is drawn, in whichever pane holds its top-left cell, scrolled or not. */
  rect: (range: RangeRef) => Rect;
}
