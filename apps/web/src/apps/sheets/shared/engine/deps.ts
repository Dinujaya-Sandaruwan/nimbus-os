import { boundingRange, MAX_COLS, MAX_ROWS } from '../model/address';
import { isCellError } from '../model/values';

import type { Node } from './ast';
import type { Area } from './calcValues';
import './functions/index';
import { getFunction } from './functions/registry';
import { parseTableSpec, resolveTableSpec, type TableInfo } from './structured';

const SHEET_CELLS = MAX_ROWS * MAX_COLS;

/** A cell's position as one number, for maps and sets: by sheet, then row, then column. */
export function cellKey(sheetId: number, row: number, col: number): number {
  return (sheetId * MAX_ROWS + row) * MAX_COLS + col;
}

export function keySheet(key: number): number {
  return Math.floor(key / SHEET_CELLS);
}

export function keyRow(key: number): number {
  return Math.floor(key / MAX_COLS) % MAX_ROWS;
}

export function keyCol(key: number): number {
  return key % MAX_COLS;
}

/** What a formula reads, found from its text before it is calculated. */
export interface Deps {
  /** Single cells, by cellKey. */
  cells: number[];
  /** Areas of more than one cell. */
  ranges: Area[];
  /** Defined names it uses, directly or through other names, upper case. */
  names: string[];
  /** It calls a volatile function, so it recalculates every time. */
  volatile: boolean;
}

/** How sheet and defined names resolve, as the engine knows them. */
export interface DepsResolver {
  sheetId(name: string): number | undefined;
  sheetSpan(first: string, last: string): number[] | undefined;
  definedName(name: string, sheetId: number): Node | undefined;
  /** Tables, for structured references, as EvalHost.table finds them. */
  table?(
    name: string | undefined,
    sheetId: number,
    row: number,
    col: number,
  ): TableInfo | undefined;
}

/**
 * What a formula on sheet `sheetId` reads. Names are followed to what they
 * refer to. The range operator's result isn't known until it runs (as in
 * `A1:INDEX(B:B,5)`), so it counts as reading the box around everything
 * its operands mention, which always contains it. Structured references
 * read their table's cells; `at`, the formula's cell, finds the table of
 * one like `[@Sales]` and the row it reads.
 */
export function extractDeps(
  ast: Node,
  sheetId: number,
  resolver: DepsResolver,
  at?: { row: number; col: number },
): Deps {
  const deps: Deps = { cells: [], ranges: [], names: [], volatile: false };
  const namesSeen = new Set<string>();
  const row = at?.row ?? -1;
  const col = at?.col ?? -1;
  let areas: Area[] = [];

  const visit = (node: Node): void => {
    switch (node.type) {
      case 'ref': {
        const { top, left, bottom, right } = node.ref;
        let ids: readonly number[] | undefined;
        if (node.sheet === undefined) ids = [sheetId];
        else if (node.sheetEnd === undefined) {
          const id = resolver.sheetId(node.sheet);
          ids = id === undefined ? undefined : [id];
        } else ids = resolver.sheetSpan(node.sheet, node.sheetEnd);
        for (const id of ids ?? []) areas.push({ sheetId: id, top, left, bottom, right });
        return;
      }
      case 'name': {
        const key = node.name.toUpperCase();
        if (namesSeen.has(key)) return;
        namesSeen.add(key);
        deps.names.push(key);
        const scope = node.sheet === undefined ? sheetId : resolver.sheetId(node.sheet);
        const target = scope === undefined ? undefined : resolver.definedName(node.name, scope);
        if (target) visit(target);
        else if (node.sheet === undefined) visit({ type: 'table', table: node.name, spec: '[]' });
        return;
      }
      case 'table': {
        const table = resolver.table?.(node.table || undefined, sheetId, row, col);
        const spec = parseTableSpec(node.spec);
        if (!table || !spec) return;
        const area = resolveTableSpec(table, spec, row);
        // Not knowing the formula's row, #This Row may read any data row.
        const read = isCellError(area)
          ? resolveTableSpec(table, { ...spec, items: [] }, row)
          : area;
        if (!isCellError(read)) areas.push(read);
        return;
      }
      case 'call': {
        const def = getFunction(node.name);
        if (def?.volatile) deps.volatile = true;
        // Not a worksheet function: a LAMBDA called by name, maybe a defined one.
        if (!def) visit({ type: 'name', name: node.name });
        for (const arg of node.args) visit(arg);
        return;
      }
      case 'invoke':
        visit(node.callee);
        for (const arg of node.args) visit(arg);
        return;
      case 'unary':
      case 'percent':
        visit(node.operand);
        return;
      case 'paren':
        visit(node.inner);
        return;
      case 'spill':
        visit(node.ref);
        return;
      case 'binary': {
        if (node.op !== ':') {
          visit(node.left);
          visit(node.right);
          return;
        }
        const outer = areas;
        areas = [];
        visit(node.left);
        visit(node.right);
        const bounds = new Map<number, Area>();
        for (const area of areas) {
          const box = bounds.get(area.sheetId);
          bounds.set(
            area.sheetId,
            box ? { ...boundingRange(box, area), sheetId: area.sheetId } : area,
          );
        }
        outer.push(...areas, ...bounds.values());
        areas = outer;
        return;
      }
      default:
        return;
    }
  };

  visit(ast);
  const cellsSeen = new Set<number>();
  const rangesSeen = new Set<string>();
  for (const area of areas) {
    if (area.top === area.bottom && area.left === area.right) {
      const key = cellKey(area.sheetId, area.top, area.left);
      if (!cellsSeen.has(key)) deps.cells.push(key);
      cellsSeen.add(key);
      continue;
    }
    const id = `${String(area.sheetId)}:${String(area.top)}:${String(area.left)}:${String(area.bottom)}:${String(area.right)}`;
    if (!rangesSeen.has(id)) deps.ranges.push(area);
    rangesSeen.add(id);
  }
  return deps;
}
