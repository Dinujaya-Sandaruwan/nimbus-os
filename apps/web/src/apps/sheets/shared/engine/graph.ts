import type { Node } from './ast';
import type { Area } from './calcValues';
import { cellKey, keyCol, keyRow, keySheet, type Deps } from './deps';
import { RangeIndex } from './rangeIndex';

/** A formula cell as the engine tracks it. */
export interface FormulaCell {
  /** Its position, as cellKey. */
  readonly key: number;
  readonly sheetId: number;
  readonly row: number;
  readonly col: number;
  readonly ast: Node;
  readonly deps: Deps;
}

/**
 * Who reads what: the formulas, the cells and ranges each reads, and the
 * reverse, so that a change can find every formula it affects. Single
 * cells are looked up by key; ranges through a RangeIndex per sheet, so a
 * column of `=SUM($A$1:A1)` doesn't make every edit scan every range.
 */
export class DependencyGraph {
  readonly formulas = new Map<number, FormulaCell>();
  readonly volatiles = new Set<number>();
  private readonly cellReaders = new Map<number, Set<number>>();
  private readonly rangeReaders = new Map<number, RangeIndex>();
  private readonly nameReaders = new Map<string, Set<number>>();

  get size(): number {
    return this.formulas.size;
  }

  add(formula: FormulaCell): void {
    const { key, deps } = formula;
    this.remove(key);
    this.formulas.set(key, formula);
    if (deps.volatile) this.volatiles.add(key);
    for (const cell of deps.cells) addTo(this.cellReaders, cell, key);
    for (const range of deps.ranges) {
      let index = this.rangeReaders.get(range.sheetId);
      if (!index) this.rangeReaders.set(range.sheetId, (index = new RangeIndex()));
      index.add(range, key);
    }
    for (const name of deps.names) addTo(this.nameReaders, name, key);
  }

  /** Forgets a formula. */
  remove(key: number): FormulaCell | undefined {
    const formula = this.formulas.get(key);
    if (!formula) return undefined;
    this.formulas.delete(key);
    this.volatiles.delete(key);
    const { deps } = formula;
    for (const cell of deps.cells) removeFrom(this.cellReaders, cell, key);
    for (const range of deps.ranges) this.rangeReaders.get(range.sheetId)?.remove(range, key);
    for (const name of deps.names) removeFrom(this.nameReaders, name, key);
    return formula;
  }

  clear(): void {
    this.formulas.clear();
    this.volatiles.clear();
    this.cellReaders.clear();
    this.rangeReaders.clear();
    this.nameReaders.clear();
  }

  /** Visits the formulas that read a cell, directly or through a range. A formula may come twice. */
  forEachReader(sheetId: number, row: number, col: number, visit: (key: number) => void): void {
    const direct = this.cellReaders.get(cellKey(sheetId, row, col));
    if (direct) for (const key of direct) visit(key);
    this.rangeReaders.get(sheetId)?.forEachContaining(row, col, (entry) => {
      for (const key of entry.readers) visit(key);
    });
  }

  /** The formulas using a defined name. */
  readersOfName(name: string): number[] {
    return [...(this.nameReaders.get(name.toUpperCase()) ?? [])];
  }

  /** The cells and ranges a formula reads, as written. */
  precedents(key: number): Area[] {
    const formula = this.formulas.get(key);
    if (!formula) return [];
    const cells = formula.deps.cells.map((cell) => {
      const row = keyRow(cell);
      const col = keyCol(cell);
      return { sheetId: keySheet(cell), top: row, left: col, bottom: row, right: col };
    });
    return [...cells, ...formula.deps.ranges.map((range) => ({ ...range }))];
  }
}

function addTo<K>(map: Map<K, Set<number>>, at: K, key: number): void {
  let set = map.get(at);
  if (!set) map.set(at, (set = new Set()));
  set.add(key);
}

function removeFrom<K>(map: Map<K, Set<number>>, at: K, key: number): void {
  const set = map.get(at);
  if (!set) return;
  set.delete(key);
  if (!set.size) map.delete(at);
}
