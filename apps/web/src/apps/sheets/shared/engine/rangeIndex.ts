import type { RangeRef } from '../model/address';

/**
 * Which formulas read which ranges of one sheet, answering "who reads this
 * cell?" without scanning every range.
 *
 * Ranges live in a grid of levels. A level has blocks of 16·4^r rows by
 * 4·4^c columns; each range goes in the finest level where it touches at
 * most two blocks each way, so it sits in at most four buckets. A point
 * query looks in one bucket per level in use; a whole-column SUM and a
 * thousand `A1:B2`s don't slow each other down. Identical ranges share
 * one entry.
 */

/** A range and the formulas (by cell key) that read it. */
export interface RangeEntry {
  readonly range: RangeRef;
  readonly readers: Set<number>;
}

interface Level {
  rowShift: number;
  colShift: number;
  buckets: Map<number, RangeEntry[]>;
}

const ROW_LEVELS = 9; // 16 rows up to 16·4^8, a million
const COL_LEVELS = 7; // 4 columns up to 4·4^6, 16384
// Bucket keys: block row times this, plus block column.
const BLOCK_COLS = 1 << 14;

function levelFor(span: number, base: number, levels: number): number {
  for (let k = 0; k < levels - 1; k++) if (span <= base * 4 ** k) return k;
  return levels - 1;
}

function rangeKey(range: RangeRef): string {
  return `${String(range.top)},${String(range.left)},${String(range.bottom)},${String(range.right)}`;
}

export class RangeIndex {
  private readonly entries = new Map<string, RangeEntry>();
  /** Levels by `rowLevel * COL_LEVELS + colLevel`, created on first use. */
  private readonly levels = new Map<number, Level>();

  get size(): number {
    return this.entries.size;
  }

  /** Records that formula `reader` reads `range`. */
  add(range: RangeRef, reader: number): void {
    const key = rangeKey(range);
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { range: { ...range }, readers: new Set() };
      this.entries.set(key, entry);
      this.place(entry, true);
    }
    entry.readers.add(reader);
  }

  /** Forgets that formula `reader` reads `range`. */
  remove(range: RangeRef, reader: number): void {
    const key = rangeKey(range);
    const entry = this.entries.get(key);
    if (!entry) return;
    entry.readers.delete(reader);
    if (entry.readers.size > 0) return;
    this.entries.delete(key);
    this.place(entry, false);
  }

  /** Visits the entries whose range contains a cell. */
  forEachContaining(row: number, col: number, visit: (entry: RangeEntry) => unknown): void {
    for (const level of this.levels.values()) {
      const bucket = level.buckets.get(
        (row >> level.rowShift) * BLOCK_COLS + (col >> level.colShift),
      );
      if (!bucket) continue;
      for (const entry of bucket) {
        const { range } = entry;
        if (row >= range.top && row <= range.bottom && col >= range.left && col <= range.right)
          visit(entry);
      }
    }
  }

  /** Visits the entries whose range overlaps `area`, each once. */
  forEachOverlapping(area: RangeRef, visit: (entry: RangeEntry) => unknown): void {
    for (const entry of this.entries.values()) {
      const { range } = entry;
      if (
        range.top <= area.bottom &&
        range.bottom >= area.top &&
        range.left <= area.right &&
        range.right >= area.left
      )
        visit(entry);
    }
  }

  /** Every entry. */
  values(): IterableIterator<RangeEntry> {
    return this.entries.values();
  }

  private place(entry: RangeEntry, add: boolean): void {
    const { range } = entry;
    const rowLevel = levelFor(range.bottom - range.top + 1, 16, ROW_LEVELS);
    const colLevel = levelFor(range.right - range.left + 1, 4, COL_LEVELS);
    const id = rowLevel * COL_LEVELS + colLevel;
    let level = this.levels.get(id);
    if (!level) {
      if (!add) return;
      level = { rowShift: 4 + 2 * rowLevel, colShift: 2 + 2 * colLevel, buckets: new Map() };
      this.levels.set(id, level);
    }
    for (let r = range.top >> level.rowShift; r <= range.bottom >> level.rowShift; r++)
      for (let c = range.left >> level.colShift; c <= range.right >> level.colShift; c++) {
        const key = r * BLOCK_COLS + c;
        const bucket = level.buckets.get(key);
        if (add) {
          if (bucket) bucket.push(entry);
          else level.buckets.set(key, [entry]);
        } else if (bucket) {
          const i = bucket.indexOf(entry);
          if (i >= 0) bucket.splice(i, 1);
          if (bucket.length === 0) level.buckets.delete(key);
        }
      }
    if (level.buckets.size === 0) this.levels.delete(id);
  }
}
