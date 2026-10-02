import { columnIndex, MAX_COLS, MAX_ROWS } from '../../../shared/model/address';
import { putCell, type Cell } from '../../../shared/model/cells';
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

/**
 * Reads a worksheet's `<sheetData>` into `sheet`: every cell's value,
 * formula and style. Rows and cells without an `r` follow the one before,
 * as some writers leave it out.
 */
export function readSheetData(sheetData: Element | undefined, sheet: Sheet, ctx: CellContext) {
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
      readCell(c, sheet, row, col, ctx);
    }
  }
}

function readCell(c: Element, sheet: Sheet, row: number, col: number, ctx: CellContext) {
  const cell: Cell = { value: readValue(c, ctx) };
  const style = ctx.style(numAttr(c, 's'));
  if (style) cell.style = style;
  const f = kid(c, 'f');
  const text = f?.textContent ?? '';
  if (f && text.trim() !== '') {
    cell.formula = formulaFromFile(text);
    if (!kid(c, 'v') && attr(c, 't') !== 'inlineStr') ctx.stale = true;
  }
  if (cell.value === null && cell.formula === undefined && !cell.style) return;
  putCell(sheet, row, col, cell);
}
