/**
 * Desktop icons sit on a grid that fills from the top-right corner down,
 * then leftwards, like the desktops people are used to. Cells are counted
 * from that corner so icons keep their place when the screen is resized.
 */
import type { Bounds } from '@/shell/window/geometry';

export const CELL_WIDTH = 96;
export const CELL_HEIGHT = 100;
const MARGIN = 12;

export interface Cell {
  /** Column counted leftwards from the right edge. */
  col: number;
  row: number;
}

export interface GridSize {
  cols: number;
  rows: number;
}

export function gridSize(area: Bounds): GridSize {
  return {
    cols: Math.max(1, Math.floor((area.width - MARGIN * 2) / CELL_WIDTH)),
    rows: Math.max(1, Math.floor((area.height - MARGIN * 2) / CELL_HEIGHT)),
  };
}

/** Top-left corner of a cell on screen. */
export function cellOrigin(cell: Cell, area: Bounds): { x: number; y: number } {
  return {
    x: area.x + area.width - MARGIN - (cell.col + 1) * CELL_WIDTH,
    y: area.y + MARGIN + cell.row * CELL_HEIGHT,
  };
}

/** The cell under a point, clamped to the grid. */
export function cellAt(point: { x: number; y: number }, area: Bounds, size: GridSize): Cell {
  const col = Math.floor((area.x + area.width - MARGIN - point.x) / CELL_WIDTH);
  const row = Math.floor((point.y - area.y - MARGIN) / CELL_HEIGHT);
  return {
    col: Math.min(size.cols - 1, Math.max(0, col)),
    row: Math.min(size.rows - 1, Math.max(0, row)),
  };
}

const keyOf = (cell: Cell) => `${cell.col}:${cell.row}`;

/**
 * Assigns every name a cell. Names with a remembered cell keep it when it
 * is still on screen and free; the rest fill the free cells in order.
 */
export function arrange(
  names: string[],
  remembered: Record<string, Cell>,
  size: GridSize,
): Map<string, Cell> {
  const result = new Map<string, Cell>();
  const taken = new Set<string>();
  const unplaced: string[] = [];

  for (const name of names) {
    const cell = remembered[name];
    if (cell && cell.col < size.cols && cell.row < size.rows && !taken.has(keyOf(cell))) {
      result.set(name, cell);
      taken.add(keyOf(cell));
    } else {
      unplaced.push(name);
    }
  }

  let next = 0;
  for (const name of unplaced) {
    let cell: Cell;
    // Past the last cell, icons stack in the final one rather than vanish.
    do {
      cell = { col: Math.floor(next / size.rows), row: next % size.rows };
      next++;
    } while (taken.has(keyOf(cell)) && next < size.cols * size.rows);
    result.set(name, cell);
    taken.add(keyOf(cell));
  }
  return result;
}

/** Moves a group of cells by the same offset, keeping them on the grid. */
export function shiftCells(
  cells: Map<string, Cell>,
  delta: { col: number; row: number },
  size: GridSize,
): Map<string, Cell> {
  const shifted = new Map<string, Cell>();
  for (const [name, cell] of cells) {
    shifted.set(name, {
      col: Math.min(size.cols - 1, Math.max(0, cell.col + delta.col)),
      row: Math.min(size.rows - 1, Math.max(0, cell.row + delta.row)),
    });
  }
  return shifted;
}

/**
 * The layout to remember after `moved` icons were dropped: every other icon
 * stays where it is, except those the moved icons landed on, which are left
 * for `arrange` to put in the next free cell.
 */
export function pinLayout(
  current: Map<string, Cell>,
  moved: Map<string, Cell>,
): Record<string, Cell> {
  const landed = new Set([...moved.values()].map(keyOf));
  const result: Record<string, Cell> = {};
  for (const [name, cell] of current) {
    if (!moved.has(name) && !landed.has(keyOf(cell))) result[name] = cell;
  }
  for (const [name, cell] of moved) result[name] = cell;
  return result;
}
