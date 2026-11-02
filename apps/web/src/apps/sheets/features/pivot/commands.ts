import type { DateSystem } from '../../shared/format/dates';
import { rangesOverlap, type CellRef, type RangeRef } from '../../shared/model/address';
import { forEachCellIn } from '../../shared/model/cells';
import type { PivotCache, PivotSource, PivotTable } from '../../shared/model/pivot';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle, patchStyle, type CellStyle } from '../../shared/model/styles';
import { findTable } from '../../shared/model/table';
import { sheetById, sheetByName, type Workbook } from '../../shared/model/workbook';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, type SheetsState, type SheetsStore } from '../../shared/store/store';
import { sheetOf, type Tx } from '../../shared/store/tx';

import {
  currentRegion,
  nextCacheId,
  nextPivotName,
  PivotSourceError,
  sourceText,
  type TableResolver,
} from './cache';
import { newPivot, refreshPivot } from './definition';
import { fitPivotColumns } from './fit';
import { pivotAt, renderOf, type PivotHit } from './query';
import type { PivotRender } from './render';
import type { PivotPlace } from './sourceText';

/**
 * PivotTables in a window: making one, changing one and refreshing them,
 * each one undoable step. A table's cells are written into the sheet as
 * Excel does, so formulas, copying and saving see them as values; the
 * table's style is painted over them (see decorator.ts).
 */

export const PIVOT_OVERLAP = 'A PivotTable report cannot overlap another PivotTable report.';
export const PIVOT_FIELDS_PANE = 'pivot-fields';

export const dateSystemOf = (workbook: Workbook): DateSystem => (workbook.date1904 ? 1904 : 1900);

/** Finds the range a table covers, header included and total row left out, by its name. */
export function tableResolver(workbook: Workbook): TableResolver {
  return (name) => {
    const found = findTable(workbook.sheets, name);
    if (!found) return undefined;
    const { range, totalsRow } = found.table;
    return {
      sheetId: found.sheet.id,
      range: totalsRow ? { ...range, bottom: range.bottom - 1 } : { ...range },
    };
  };
}

/** The ranges a PivotTable's cells cover: its body, and its filter fields. */
export function pivotAreas(render: PivotRender): RangeRef[] {
  return render.pageRange ? [render.range, render.pageRange] : [render.range];
}

/** The PivotTable the active cell is in, if any. */
export function selectedPivot(
  state: Pick<SheetsState, 'engine' | 'activeSheet' | 'selection'>,
): PivotHit | undefined {
  const { row, col } = state.selection.active;
  return pivotAt(state.engine.workbook, state.activeSheet, row, col);
}

/** What Insert > PivotTable offers as its source: the active cell's table, or its current region. */
export function proposedSource(state: SheetsState): string {
  const sheet = activeSheetOf(state);
  const { active, ranges } = state.selection;
  const table = sheet.tables?.find((t) =>
    rangesOverlap(t.range, {
      top: active.row,
      left: active.col,
      bottom: active.row,
      right: active.col,
    }),
  );
  if (table) return table.name;
  const range = ranges.length === 1 && ranges[0];
  const multi = range && (range.bottom > range.top || range.right > range.left);
  const region = multi ? range : currentRegion(sheet, active.row, active.col);
  return region ? sourceText({ type: 'range', sheet: sheet.name, range: region }) : '';
}

/** Whether a table's cells, worked out as `render`, would land on another PivotTable of the sheet. */
function overlapsOther(workbook: Workbook, sheetId: number, render: PivotRender, skip?: number) {
  const sheet = sheetById(workbook, sheetId);
  const system = dateSystemOf(workbook);
  return (sheet?.pivotTables ?? []).some((table, index) => {
    if (index === skip) return false;
    const cache = workbook.pivotCaches?.find((c) => c.id === table.cacheId);
    if (!cache) return false;
    const other = pivotAreas(renderOf(cache, table, system));
    return pivotAreas(render).some((a) => other.some((b) => rangesOverlap(a, b)));
  });
}

/** Puts a value in place and records how to take it back. */
function swap<T>(tx: Tx, get: () => T, put: (value: T) => void, next: T): void {
  const before = get();
  put(next);
  tx.record({ undo: () => put(before), redo: () => put(next) });
}

/** Replaces a workbook's caches, undoably. */
function setCaches(tx: Tx, caches: PivotCache[]): void {
  swap(
    tx,
    () => tx.workbook.pivotCaches,
    (value) => {
      tx.workbook.pivotCaches = value;
    },
    caches,
  );
}

/** Replaces a sheet's PivotTables, undoably. */
function setTables(tx: Tx, sheetId: number, tables: PivotTable[]): void {
  swap(
    tx,
    () => sheetOf(tx.workbook, sheetId).pivotTables,
    (value) => {
      sheetOf(tx.workbook, sheetId).pivotTables = value;
    },
    tables,
  );
}

const key = (row: number, col: number) => `${String(row)},${String(col)}`;

/** The cell formats a table's cell takes: its number format, and the compact form's indent. */
function cellFormat(numFmt: string | undefined, indent: number | undefined): Partial<CellStyle> {
  return {
    numFmt: numFmt ?? 'General',
    indent: indent ?? 0,
    hAlign: indent ? 'left' : 'general',
  };
}

/**
 * Writes a table's cells into its sheet, emptying the cells it covered
 * before and no longer does.
 */
export function writePivotCells(
  tx: Tx,
  sheetId: number,
  before: PivotRender | undefined,
  after: PivotRender | undefined,
): void {
  const book = tx.workbook;
  const sheet = sheetOf(book, sheetId);
  const wanted = new Map((after?.cells ?? []).map((cell) => [key(cell.row, cell.col), cell]));
  const covered = [...(before ? pivotAreas(before) : []), ...(after ? pivotAreas(after) : [])];
  // Cells of the old or new area the new table leaves empty.
  const clear: CellRef[] = [];
  for (const area of covered)
    forEachCellIn(sheet, area, (_cell, row, col) => {
      if (!wanted.has(key(row, col))) clear.push({ row, col });
    });
  for (const { row, col } of clear) {
    if (tx.engine.getValue(sheetId, row, col) !== null || tx.engine.getFormula(sheetId, row, col))
      tx.setCell(sheetId, row, col, null);
    const id = styleIdAt(sheetOf(book, sheetId), row, col);
    const style = getStyle(book.styles, id);
    if (style.numFmt !== 'General' || style.indent !== 0)
      tx.setStyleId(sheetId, row, col, patchStyle(book.styles, id, cellFormat(undefined, 0)));
  }
  for (const cell of wanted.values()) {
    const { row, col, value } = cell;
    if (tx.engine.getFormula(sheetId, row, col) || tx.engine.getValue(sheetId, row, col) !== value)
      tx.setCell(sheetId, row, col, value);
    const id = styleIdAt(sheetOf(book, sheetId), row, col);
    const style = getStyle(book.styles, id);
    const format = cellFormat(cell.numFmt, cell.indent);
    if (
      style.numFmt !== format.numFmt ||
      style.indent !== format.indent ||
      style.hAlign !== format.hAlign
    )
      tx.setStyleId(sheetId, row, col, patchStyle(book.styles, id, format));
  }
  // Style changes alone change no value: the rows still need drawing again.
  const rows = new Set<number>();
  for (const area of covered) for (let r = area.top; r <= area.bottom; r++) rows.add(r);
  tx.touch(sheetId, rows);
}

/** Writes a changed table's cells, then sizes its columns if the table asks for that. */
function drawPivot(
  tx: Tx,
  sheetId: number,
  table: PivotTable,
  before: PivotRender | undefined,
  after: PivotRender,
): void {
  writePivotCells(tx, sheetId, before, after);
  fitPivotColumns(tx, sheetId, table, after);
}

/** What a change to a table answers: nothing when done, or why not in Excel's words. */
export type PivotResult = string | undefined;

/**
 * Puts a changed table (and, when given, its changed cache) in place of
 * the one at `index` on a sheet, writing its cells: the Fields pane, the
 * dialogs and the ribbon all change tables through this.
 */
export function updatePivot(
  store: SheetsStore,
  sheetId: number,
  index: number,
  table: PivotTable,
  label = 'PivotTable',
  cache?: PivotCache,
): PivotResult {
  const book = store.getState().engine.workbook;
  const sheet = sheetById(book, sheetId);
  const old = sheet?.pivotTables?.[index];
  const oldCache = old && book.pivotCaches?.find((c) => c.id === old.cacheId);
  if (!sheet || !old || !oldCache) return undefined;
  const system = dateSystemOf(book);
  const nextCache = cache ?? oldCache;
  const render = renderOf(nextCache, table, system);
  if (overlapsOther(book, sheetId, render, index)) return PIVOT_OVERLAP;
  const before = renderOf(oldCache, old, system);
  store.getState().transact(label, (tx) => {
    if (cache)
      setCaches(
        tx,
        (tx.workbook.pivotCaches ?? []).map((c) => (c.id === cache.id ? cache : c)),
      );
    const tables = [...(sheetOf(tx.workbook, sheetId).pivotTables ?? [])];
    tables[index] = table;
    setTables(tx, sheetId, tables);
    drawPivot(tx, sheetId, table, before, render);
  });
  return undefined;
}

/**
 * Insert > PivotTable's OK: reads the source into a new cache and puts an
 * empty table at the place chosen, or at A3 of a new sheet before the
 * one showing, which then shows with the table's first cell selected.
 */
export function createPivot(
  store: SheetsStore,
  source: PivotSource,
  place: PivotPlace | undefined,
  build: (cache: PivotCache, table: PivotTable) => PivotTable = (_cache, table) => table,
): PivotResult {
  const state = store.getState();
  const book = state.engine.workbook;
  const resolve = tableResolver(book);
  let made: ReturnType<typeof newPivot>;
  const at = place ? { row: place.row, col: place.col } : { row: 2, col: 0 };
  try {
    made = newPivot(book, source, at, nextPivotName(book), nextCacheId(book), resolve);
  } catch (error) {
    if (error instanceof PivotSourceError) return error.message;
    throw error;
  }
  const table = build(made.cache, made.table);
  const system = dateSystemOf(book);
  const render = renderOf(made.cache, table, system);
  let targetId: number;
  if (place) {
    const target = sheetByName(book, place.sheet);
    if (!target) return 'The PivotTable report destination reference isn’t valid.';
    targetId = target.id;
    if (overlapsOther(book, targetId, render)) return PIVOT_OVERLAP;
  }
  const label = 'PivotTable';
  state.transact(label, (tx) => {
    if (!place) {
      const index = tx.workbook.sheets.findIndex((s) => s.id === state.activeSheet);
      targetId = tx.structure((engine) => engine.addSheet(undefined, Math.max(0, index))).sheetId;
    }
    setCaches(tx, [...(tx.workbook.pivotCaches ?? []), made.cache]);
    setTables(tx, targetId, [...(sheetOf(tx.workbook, targetId).pivotTables ?? []), table]);
    drawPivot(tx, targetId, table, undefined, render);
    store.getState().setActiveSheet(targetId);
    store.getState().select(cellSelection(render.location.row, render.location.col));
  });
  store.getState().showPane(PIVOT_FIELDS_PANE);
  return undefined;
}

/**
 * Refresh: reads a cache's source again and redraws every table on it,
 * keeping their layouts. Answers Excel's message when the source is gone.
 */
export function refreshCache(store: SheetsStore, cacheId: number): PivotResult {
  const book = store.getState().engine.workbook;
  const cache = book.pivotCaches?.find((c) => c.id === cacheId);
  if (!cache) return undefined;
  const users = book.sheets.flatMap((sheet) =>
    (sheet.pivotTables ?? []).flatMap((table, index) =>
      table.cacheId === cacheId ? [{ sheetId: sheet.id, index, table }] : [],
    ),
  );
  let fresh: ReturnType<typeof refreshPivot>;
  try {
    fresh = refreshPivot(
      book,
      cache,
      users.map((u) => u.table),
      tableResolver(book),
    );
  } catch (error) {
    if (error instanceof PivotSourceError) return error.message;
    throw error;
  }
  const system = dateSystemOf(book);
  store.getState().transact('Refresh', (tx) => {
    setCaches(
      tx,
      (tx.workbook.pivotCaches ?? []).map((c) => (c.id === cacheId ? fresh.cache : c)),
    );
    users.forEach(({ sheetId, index, table }, k) => {
      const next = fresh.tables[k] ?? table;
      const tables = [...(sheetOf(tx.workbook, sheetId).pivotTables ?? [])];
      tables[index] = next;
      setTables(tx, sheetId, tables);
      drawPivot(
        tx,
        sheetId,
        next,
        renderOf(cache, table, system),
        renderOf(fresh.cache, next, system),
      );
    });
  });
  return undefined;
}

/** Data > Refresh All: every cache in the workbook; the first problem met, if any. */
export function refreshAll(store: SheetsStore): PivotResult {
  const ids = (store.getState().engine.workbook.pivotCaches ?? []).map((c) => c.id);
  for (const id of ids) {
    const problem = refreshCache(store, id);
    if (problem) return problem;
  }
  return undefined;
}

/** Actions > Clear > Clear All: empties a table of fields, keeping it on the sheet. */
export function clearPivot(store: SheetsStore, hit: PivotHit): void {
  const { table } = hit;
  updatePivot(
    store,
    hit.sheetId,
    hit.index,
    {
      ...table,
      rows: [],
      cols: [],
      pages: [],
      data: [],
      filters: [],
      fields: table.fields.map((f) => ({ ...f, hidden: [], collapsed: [], pageItem: undefined })),
    },
    'Clear PivotTable',
  );
}

/** Removes a table from its sheet with its cells, and its cache when nothing else reads it. */
export function deletePivot(store: SheetsStore, hit: PivotHit): void {
  store.getState().transact('Delete PivotTable', (tx) => {
    const tables = (sheetOf(tx.workbook, hit.sheetId).pivotTables ?? []).filter(
      (_t, i) => i !== hit.index,
    );
    setTables(tx, hit.sheetId, tables);
    const used = tx.workbook.sheets.some((s) =>
      (s.pivotTables ?? []).some((t) => t.cacheId === hit.table.cacheId),
    );
    if (!used)
      setCaches(
        tx,
        (tx.workbook.pivotCaches ?? []).filter((c) => c.id !== hit.table.cacheId),
      );
    writePivotCells(tx, hit.sheetId, hit.render, undefined);
  });
}

/** Move PivotTable: the same table at a new place, on its sheet or another. */
export function movePivot(store: SheetsStore, hit: PivotHit, place: PivotPlace): PivotResult {
  const book = store.getState().engine.workbook;
  const target = sheetByName(book, place.sheet);
  if (!target) return 'The PivotTable report destination reference isn’t valid.';
  const moved = { ...hit.table, location: { row: place.row, col: place.col } };
  const render = renderOf(hit.cache, moved, dateSystemOf(book));
  const skip = target.id === hit.sheetId ? hit.index : undefined;
  if (overlapsOther(book, target.id, render, skip)) return PIVOT_OVERLAP;
  store.getState().transact('Move PivotTable', (tx) => {
    const from = (sheetOf(tx.workbook, hit.sheetId).pivotTables ?? []).filter(
      (_t, i) => i !== hit.index,
    );
    setTables(tx, hit.sheetId, from);
    writePivotCells(tx, hit.sheetId, hit.render, undefined);
    setTables(tx, target.id, [...(sheetOf(tx.workbook, target.id).pivotTables ?? []), moved]);
    drawPivot(tx, target.id, moved, undefined, render);
    store.getState().setActiveSheet(target.id);
    store.getState().select(cellSelection(render.location.row, render.location.col));
  });
  return undefined;
}

/** Change Data Source: the table's cache read from a new source, the layout kept. */
export function changeSource(store: SheetsStore, hit: PivotHit, source: PivotSource): PivotResult {
  const book = store.getState().engine.workbook;
  const moved = { ...hit.cache, source };
  let fresh: ReturnType<typeof refreshPivot>;
  try {
    fresh = refreshPivot(book, moved, [hit.table], tableResolver(book));
  } catch (error) {
    if (error instanceof PivotSourceError) return error.message;
    throw error;
  }
  const next = fresh.tables[0] ?? hit.table;
  // Other tables sharing the cache keep reading the old source, through a cache of their own.
  const shared = book.sheets.some((s) =>
    (s.pivotTables ?? []).some(
      (t, i) => t.cacheId === hit.cache.id && !(s.id === hit.sheetId && i === hit.index),
    ),
  );
  if (!shared)
    return updatePivot(store, hit.sheetId, hit.index, next, 'Change Data Source', fresh.cache);
  const id = nextCacheId(book);
  const cache = { ...fresh.cache, id };
  const table = { ...next, cacheId: id };
  const render = renderOf(cache, table, dateSystemOf(book));
  store.getState().transact('Change Data Source', (tx) => {
    setCaches(tx, [...(tx.workbook.pivotCaches ?? []), cache]);
    const tables = [...(sheetOf(tx.workbook, hit.sheetId).pivotTables ?? [])];
    tables[hit.index] = table;
    setTables(tx, hit.sheetId, tables);
    writePivotCells(tx, hit.sheetId, hit.render, render);
  });
  return undefined;
}
