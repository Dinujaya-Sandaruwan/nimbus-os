import { MAX_COLS, MAX_ROWS } from '../model/address';
import type { Sheet } from '../model/sheet';

/**
 * Where each row or column of a sheet sits, in pixels at a zoom. Most rows
 * and columns have the sheet's default size, so only the others are kept,
 * sorted with running totals: finding where row 1,000,000 starts or which
 * row is at a pixel is a binary search, never a walk down the sheet.
 */
export class Axis {
  /** How many rows or columns there are. */
  readonly count: number;
  /** The default size, zoomed. */
  readonly base: number;
  private readonly keys: number[];
  private readonly sizes: number[];
  /** `before[i]`: how much the sizes of `keys[0..i)` differ from the default, in total. */
  private readonly before: number[];

  /**
   * `sizes` are 100% pixels by index for those that differ from `base`,
   * hidden ones as 0; `scale` is the zoom as a fraction.
   */
  constructor(count: number, base: number, sizes: Map<number, number>, scale = 1) {
    this.count = count;
    this.base = base * scale;
    this.keys = [...sizes.keys()].filter((key) => key >= 0 && key < count).sort((a, b) => a - b);
    this.sizes = this.keys.map((key) => (sizes.get(key) ?? base) * scale);
    this.before = [];
    let total = 0;
    for (let i = 0; i < this.keys.length; i++) {
      this.before.push(total);
      total += (this.sizes[i] ?? 0) - this.base;
    }
    this.before.push(total);
  }

  /** The index of the first kept size at or after `index`. */
  private lowerBound(index: number): number {
    let lo = 0;
    let hi = this.keys.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((this.keys[mid] ?? 0) < index) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /** The size of one row or column; 0 when hidden. */
  size(index: number): number {
    const at = this.lowerBound(index);
    return this.keys[at] === index ? (this.sizes[at] ?? this.base) : this.base;
  }

  /** Where `index` starts, from the start of the sheet. */
  offset(index: number): number {
    const clamped = Math.max(0, Math.min(index, this.count));
    return clamped * this.base + (this.before[this.lowerBound(clamped)] ?? 0);
  }

  /** Where `index` ends. */
  end(index: number): number {
    return this.offset(index + 1);
  }

  /** The whole sheet's length. */
  get total(): number {
    return this.offset(this.count);
  }

  /**
   * The row or column at `pixel`, clamped to the sheet. Hidden ones are
   * never found: a pixel on a boundary belongs to the next shown one.
   */
  indexAt(pixel: number): number {
    if (pixel <= 0) return this.nextShown(0);
    let lo = 0;
    let hi = this.count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.offset(mid) <= pixel) lo = mid;
      else hi = mid - 1;
    }
    return this.size(lo) > 0 ? lo : this.nextShown(lo);
  }

  /** `index`, or the first row or column after it that isn't hidden; the last shown one past the end. */
  nextShown(index: number): number {
    for (let i = index; i < this.count; i++) if (this.size(i) > 0) return i;
    return this.prevShown(this.count - 1);
  }

  /** `index`, or the first row or column before it that isn't hidden; the first shown one before the start. */
  prevShown(index: number): number {
    for (let i = index; i >= 0; i--) if (this.size(i) > 0) return i;
    return index < this.count - 1 ? this.nextShown(index + 1) : 0;
  }
}

/** The sizes a sheet keeps for its rows or columns, hidden ones as 0. */
function sizesOf(explicit: Map<number, number>, hidden: Set<number>): Map<number, number> {
  if (hidden.size === 0) return explicit;
  const sizes = new Map(explicit);
  for (const index of hidden) sizes.set(index, 0);
  return sizes;
}

/** The rows of `sheet` at `zoom` percent. */
export function rowAxis(sheet: Sheet, zoom = sheet.zoom): Axis {
  return new Axis(
    MAX_ROWS,
    sheet.defaultRowHeight,
    sizesOf(sheet.rowHeights, sheet.hiddenRows),
    zoom / 100,
  );
}

/** The columns of `sheet` at `zoom` percent. */
export function colAxis(sheet: Sheet, zoom = sheet.zoom): Axis {
  return new Axis(
    MAX_COLS,
    sheet.defaultColWidth,
    sizesOf(sheet.colWidths, sheet.hiddenCols),
    zoom / 100,
  );
}
