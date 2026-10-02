import { translateFormula } from '../../../shared/engine/translate';
import { columnIndex, MAX_COLS, MAX_ROWS, type RangeRef } from '../../../shared/model/address';
import { getCell, putCell, type Cell } from '../../../shared/model/cells';
import type { Sheet } from '../../../shared/model/sheet';
import { cellError, parseError, type CellValue } from '../../../shared/model/values';
import { dateToSerial, type DateSystem } from '../../../shared/format/dates';
import { attr, kid, kids, numAttr, textOf } from '../../../shared/ooxml/xml';

import { formulaFromFile } from './formulas';
import { richText } from './strings';

/** What reading a sheet's cells needs from the rest of the workbook. */
export interface CellContext {
  strings: string[];
  /** The model style id of the `cellXfs` index a cell names. */
  style: (xf: number | undefined) => number;
  dateSystem: DateSystem;
  /** Set when a formula came without a saved value, so the workbook needs calculating. */
  stale: boolean;
}

/** A cell reference such as `AB12` as 0-based row and column. */
export function parseCellRef(ref: string | null): { row: number; col: number } | undefined {
  const match = ref && /^\$?([A-Za-z]{1,3})\$?(\d{1,7})$/.exec(ref);
  if (!match) return undefined;
  const row = Number(match[2]) - 1;
  const col = columnIndex(match[1] ?? '');
  return row >= 0 && row < MAX_ROWS && col >= 0 && col < MAX_COLS ? { row, col } : undefined;
}

/** A range such as `A1:C3` (or one cell, `A1`), corners in either order. */
export function parseRangeRef(ref: string | null): RangeRef | undefined {
  const [first = '', second] = (ref ?? '').split(':');
  const a = parseCellRef(first);
  const b = second === undefined ? a : parseCellRef(second);
  if (!a || !b) return undefined;
  return {
    top: Math.min(a.row, b.row),
    left: Math.min(a.col, b.col),
    bottom: Math.max(a.row, b.row),
    right: Math.max(a.col, b.col),
  };
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?)?/;

/** An ISO 8601 date (a `t="d"` cell) as a serial number. */
export function isoToSerial(text: string, system: DateSystem): number | undefined {
  const match = ISO_DATE.exec(text.trim());
  if (!match) return undefined;
  const [, y, m, d, hh = '0', mm = '0', ss = '0'] = match;
  const day = dateToSerial(Number(y), Number(m), Number(d), system);
  if (day === undefined) return undefined;
  return day + (Number(hh) * 3600 + Number(mm) * 60 + Number(ss)) / 86400;
}

/** A cell's saved value, by its type (`t`). */
function readValue(c: Element, ctx: CellContext): CellValue {
  const type = attr(c, 't') ?? 'n';
  if (type === 'inlineStr') return richText(kid(c, 'is'));
  const v = kid(c, 'v');
  if (!v) return null;
  const raw = v.textContent;
  switch (type) {
    case 's':
      return ctx.strings[Number(raw)] ?? '';
    case 'str':
      return textOf(v);
    case 'b':
      return raw.trim() === '1' || raw.trim().toLowerCase() === 'true';
    case 'e':
      return parseError(raw.trim()) ?? cellError('#VALUE!');
    case 'd':
      return isoToSerial(raw, ctx.dateSystem) ?? null;
    default: {
      if (raw.trim() === '') return null;
      const number = Number(raw);
      return Number.isFinite(number) ? number : null;
    }
  }
}

/** The most cells an array formula from a file may spill into; larger ones read as single cells. */
const MAX_SPILL_CELLS = 1_000_000;

/** What reading one sheet's formulas tracks across its cells. */
interface FormulaState {
  /** Shared formulas' master cells by `si`: the formula as the model keeps it, and where it is. */
  masters: Map<string, { formula: string; row: number; col: number }>;
  /** Cells sharing a formula whose master hadn't been read yet. */
  pending: { si: string; row: number; col: number }[];
  /** Array formulas covering more than their own cell. */
  arrays: { row: number; col: number; range: RangeRef }[];
}

/**
 * Reads a worksheet's `<sheetData>` into `sheet`: every cell's value,
 * formula and style. Rows and cells without an `r` follow the one before,
 * as some writers leave it out.
 *
 * Shared formulas, which a file stores once for a block of cells, are
 * given to each cell as Excel shows it there, shifted as if copied. Array
 * formulas covering several cells, dynamic (Excel 365's spills, marked
 * with `cm`) or entered with Ctrl+Shift+Enter, become a spill from their
 * top-left cell, whose saved values fill the rest.
 */
export function readSheetData(sheetData: Element | undefined, sheet: Sheet, ctx: CellContext) {
  const state: FormulaState = { masters: new Map(), pending: [], arrays: [] };
  let row = -1;
  for (const rowNode of kids(sheetData, 'row')) {
    const r = numAttr(rowNode, 'r');
    row = r === undefined ? row + 1 : r - 1;
    if (row < 0 || row >= MAX_ROWS) continue;
    let col = -1;
    for (const c of kids(rowNode, 'c')) {
      const at = parseCellRef(attr(c, 'r'));
      if (at) ({ row, col } = { row: at.row, col: at.col });
      else col += 1;
      if (col >= MAX_COLS) continue;
      readCell(c, sheet, row, col, ctx, state);
    }
  }
  for (const { si, row: r, col: c } of state.pending) {
    const master = state.masters.get(si);
    const cell = getCell(sheet, r, c);
    if (!cell) continue;
    if (master) cell.formula = translateFormula(master.formula, r - master.row, c - master.col);
    else delete cell.formula;
  }
  for (const array of state.arrays) markSpill(sheet, array.row, array.col, array.range);
}

/** Makes the cells an array formula covers its spill, keeping their saved values. */
function markSpill(sheet: Sheet, row: number, col: number, range: RangeRef) {
  for (let r = range.top; r <= range.bottom; r++)
    for (let c = range.left; c <= range.right; c++) {
      if (r === row && c === col) continue;
      const cell = getCell(sheet, r, c);
      if (cell?.formula !== undefined) continue;
      if (cell) cell.spillFrom = { row, col };
      else putCell(sheet, r, c, { value: null, spillFrom: { row, col } });
    }
}

function readFormula(
  f: Element,
  row: number,
  col: number,
  state: FormulaState,
): Pick<Cell, 'formula' | 'spill'> | undefined {
  const text = f.textContent;
  const type = attr(f, 't');
  if (type === 'shared') {
    const si = attr(f, 'si') ?? '';
    if (text.trim() !== '') {
      const formula = formulaFromFile(text);
      state.masters.set(si, { formula, row, col });
      return { formula };
    }
    const master = state.masters.get(si);
    if (!master) {
      state.pending.push({ si, row, col });
      return { formula: '' };
    }
    return { formula: translateFormula(master.formula, row - master.row, col - master.col) };
  }
  if (text.trim() === '') return undefined;
  const formula = formulaFromFile(text);
  if (type !== 'array') return { formula };
  const range = parseRangeRef(attr(f, 'ref'));
  if (range?.top !== row || range.left !== col) return { formula };
  const rows = range.bottom - range.top + 1;
  const cols = range.right - range.left + 1;
  if (rows * cols === 1 || rows * cols > MAX_SPILL_CELLS) return { formula };
  state.arrays.push({ row, col, range });
  return { formula, spill: { rows, cols } };
}

function readCell(
  c: Element,
  sheet: Sheet,
  row: number,
  col: number,
  ctx: CellContext,
  state: FormulaState,
) {
  const cell: Cell = { value: readValue(c, ctx) };
  const style = ctx.style(numAttr(c, 's'));
  if (style) cell.style = style;
  const f = kid(c, 'f');
  const formula = f && readFormula(f, row, col, state);
  if (formula) {
    Object.assign(cell, formula);
    if (!kid(c, 'v') && attr(c, 't') !== 'inlineStr') ctx.stale = true;
  }
  if (cell.value === null && cell.formula === undefined && !cell.style) return;
  putCell(sheet, row, col, cell);
}
