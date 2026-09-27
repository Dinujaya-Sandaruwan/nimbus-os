/**
 * The well: ten columns of settled blocks, twenty rows showing and a few
 * hidden above where pieces appear.
 */
import { cellsOf, type Kind, type Rotation } from './pieces';

export const COLS = 10;
export const VISIBLE = 20;
/** Rows above the top of the well, out of sight. */
export const HIDDEN = 3;
export const ROWS = HIDDEN + VISIBLE;

export class Board {
  /** Each cell's piece, row by row from the top; null is empty. */
  readonly cells: (Kind | null)[] = new Array<Kind | null>(COLS * ROWS).fill(null);

  get(x: number, y: number): Kind | null {
    return this.cells[y * COLS + x] ?? null;
  }

  /** Whether a cell is wall, floor or a block (above the well is open). */
  solid(x: number, y: number): boolean {
    if (x < 0 || x >= COLS || y >= ROWS) return true;
    if (y < 0) return false;
    return this.get(x, y) !== null;
  }

  /** Whether a piece fits with its box at (x, y). */
  fits(kind: Kind, rotation: Rotation, x: number, y: number): boolean {
    for (const cell of cellsOf(kind, rotation)) {
      if (this.solid(x + cell.x, y + cell.y)) return false;
    }
    return true;
  }

  /** Writes a piece into the well. */
  place(kind: Kind, rotation: Rotation, x: number, y: number): void {
    for (const cell of cellsOf(kind, rotation)) {
      const cx = x + cell.x;
      const cy = y + cell.y;
      if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) this.cells[cy * COLS + cx] = kind;
    }
  }

  /** Rows with no gaps, top to bottom. */
  fullRows(): number[] {
    const rows: number[] = [];
    for (let y = 0; y < ROWS; y++) {
      let full = true;
      for (let x = 0; x < COLS && full; x++) full = this.get(x, y) !== null;
      if (full) rows.push(y);
    }
    return rows;
  }

  /** Whether nothing would be left once `rows` are cleared. */
  emptyWithout(rows: readonly number[]): boolean {
    for (let y = 0; y < ROWS; y++) {
      if (rows.includes(y)) continue;
      for (let x = 0; x < COLS; x++) if (this.get(x, y) !== null) return false;
    }
    return true;
  }

  /**
   * Removes `rows` and lets everything above fall into their place. Fills
   * `drop` with how many rows each row now showing fell, for animating it.
   */
  collapse(rows: readonly number[], drop: Int8Array): void {
    drop.fill(0);
    let target = ROWS - 1;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (rows.includes(y)) continue;
      if (target !== y) {
        for (let x = 0; x < COLS; x++) this.cells[target * COLS + x] = this.get(x, y);
      }
      drop[target] = target - y;
      target--;
    }
    for (; target >= 0; target--) {
      for (let x = 0; x < COLS; x++) this.cells[target * COLS + x] = null;
      drop[target] = 0;
    }
  }

  clear(): void {
    this.cells.fill(null);
  }
}
