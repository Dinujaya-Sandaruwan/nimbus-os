import type { PivotDataRequest } from '../../shared/engine/functions/registry';
import type { DateSystem } from '../../shared/format/dates';
import type { RangeRef } from '../../shared/model/address';
import type { PivotCache, PivotTable } from '../../shared/model/pivot';
import { cellError, type CellValue } from '../../shared/model/values';
import type { Workbook } from '../../shared/model/workbook';
import { aggregate } from './aggregate';
import { computePivot } from './compute';
import { itemKey, valueLabel } from './items';
import type { PivotCell, PivotPathItem, PivotRender } from './render';

const REF = cellError('#REF!');

/** A PivotTable found on a sheet, with its cache and its cells. */
export interface PivotHit {
  sheetId: number;
  index: number;
  table: PivotTable;
  cache: PivotCache;
  render: PivotRender;
}

const renders = new WeakMap<
  PivotTable,
  { cache: PivotCache; system: DateSystem; render: PivotRender }
>();

/** A table's cells, worked out once for each version of the table and its cache. */
export function renderOf(
  cache: PivotCache,
  table: PivotTable,
  system: DateSystem = 1900,
): PivotRender {
  const memo = renders.get(table);
  if (memo?.cache === cache && memo.system === system) return memo.render;
  const render = computePivot(cache, table, { dateSystem: system });
  renders.set(table, { cache, system, render });
  return render;
}

function inside(range: RangeRef | undefined, row: number, col: number): boolean {
  return (
    !!range && row >= range.top && row <= range.bottom && col >= range.left && col <= range.right
  );
}

/** The PivotTable covering a cell (its filter fields included), if any. */
export function pivotAt(
  workbook: Workbook,
  sheetId: number,
  row: number,
  col: number,
): PivotHit | undefined {
  const sheet = workbook.sheets.find((s) => s.id === sheetId);
  const system: DateSystem = workbook.date1904 ? 1904 : 1900;
  for (const [index, table] of (sheet?.pivotTables ?? []).entries()) {
    const cache = workbook.pivotCaches?.find((c) => c.id === table.cacheId);
    if (!cache) continue;
    const render = renderOf(cache, table, system);
    if (inside(render.range, row, col) || inside(render.pageRange, row, col))
      return { sheetId, index, table, cache, render };
  }
  return undefined;
}

const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The field a GETPIVOTDATA field name means: its name in the table, or in the source. */
function fieldNamed(cache: PivotCache, table: PivotTable, name: string): number {
  const custom = table.fields.findIndex((f) => f.name !== undefined && sameText(f.name, name));
  return custom >= 0 ? custom : cache.fields.findIndex((f) => sameText(f.name, name));
}

/** Whether a GETPIVOTDATA item names a cell's item: by value, or as the item's label reads. */
function itemMatches(
  cache: PivotCache,
  field: number,
  value: CellValue,
  item: CellValue,
  system: DateSystem,
): boolean {
  if (itemKey(value) === itemKey(item)) return true;
  if (typeof value !== 'number' || typeof item !== 'string') return false;
  if (item.trim() !== '' && Number(item) === value) return true;
  return sameText(valueLabel(value, cache.fields[field]?.numFmt, system), item);
}

/**
 * GETPIVOTDATA's answer: the value cell of `dataField` whose row and column
 * items are exactly the pairs given (fields left out mean their totals), or
 * #REF! when the table doesn't show that value. A filter field may be named
 * only with the one item it is set to.
 */
export function getPivotData(
  cache: PivotCache,
  table: PivotTable,
  render: PivotRender,
  dataField: string,
  pairs: readonly { field: string; item: CellValue }[],
  system: DateSystem = 1900,
): CellValue {
  const data = table.data.findIndex(
    (d) => sameText(d.name, dataField) || sameText(cache.fields[d.field]?.name ?? '', dataField),
  );
  if (data < 0) return REF;
  const wanted = new Map<number, CellValue>();
  for (const { field: name, item } of pairs) {
    const field = fieldNamed(cache, table, name);
    if (field < 0 || wanted.has(field)) return REF;
    if (table.pages.includes(field)) {
      const options = table.fields[field];
      if (options?.multipleItems || options?.pageItem === undefined) return REF;
      if (!itemMatches(cache, field, options.pageItem, item, system)) return REF;
      continue;
    }
    wanted.set(field, item);
  }
  const matches = (path: readonly PivotPathItem[]) =>
    path.every(({ field, value }) => {
      const item = wanted.get(field);
      return item !== undefined && itemMatches(cache, field, value, item, system);
    });
  for (const cell of render.cells) {
    if (cell.kind !== 'value' || cell.data !== data || cell.fn) continue;
    const rowPath = cell.rowPath ?? [];
    const colPath = cell.colPath ?? [];
    if (rowPath.length + colPath.length !== wanted.size) continue;
    if (matches(rowPath) && matches(colPath)) return cell.value ?? 0;
  }
  return REF;
}

/** The engine's `pivotData` option for a workbook: GETPIVOTDATA over its PivotTables. */
export function pivotDataSource(
  workbook: () => Workbook,
): (request: PivotDataRequest) => CellValue | undefined {
  return ({ dataField, sheetId, row, col, pairs }) => {
    const book = workbook();
    const hit = pivotAt(book, sheetId, row, col);
    if (!hit) return undefined;
    const system: DateSystem = book.date1904 ? 1904 : 1900;
    return getPivotData(hit.cache, hit.table, hit.render, dataField, pairs, system);
  };
}

/** A drill-through: the source records behind a value, under the source's headings. */
export interface DrillThrough {
  header: string[];
  rows: CellValue[][];
  numFmts: (string | undefined)[];
}

/**
 * Show Details (double-clicking a value): the records that make up a value
 * cell, after the table's filters, with every source column, in source
 * order. Excel puts them on a new sheet as a table.
 */
export function drillThrough(
  cache: PivotCache,
  table: PivotTable,
  cell: Pick<PivotCell, 'rowPath' | 'colPath'>,
  system: DateSystem = 1900,
): DrillThrough {
  const pd = aggregate(cache, table, system);
  const source = cache.fields
    .map((field, index) => ({ field, index }))
    .filter(({ field, index }) => !field.group || field.group.base === index);
  const path = [...(cell.rowPath ?? []), ...(cell.colPath ?? [])];
  const rows: CellValue[][] = [];
  for (const record of pd.records) {
    const keep = path.every(({ field, value }) => {
      const { items, ofRecord } = pd.items(field);
      const item = items[ofRecord[record] ?? -1];
      return !!item && itemKey(item.value) === itemKey(value);
    });
    if (!keep) continue;
    const values = cache.records[record] ?? [];
    rows.push(source.map(({ index }) => values[index] ?? null));
  }
  return {
    header: source.map(({ field }) => field.name),
    rows,
    numFmts: source.map(({ field }) => field.numFmt),
  };
}
