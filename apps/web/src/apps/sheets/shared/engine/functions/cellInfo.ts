import { columnName, sheetPrefix } from '../../model/address';
import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, RefValue, type Area, type Value } from '../calcValues';

import { scalarArg } from './args';
import { registerFunctions, type Arg, type CallContext, type CellLook } from './registry';

/**
 * Information about cells and the workbook: CELL, INFO, SHEET, SHEETS,
 * ISFORMULA and FORMULATEXT. They read the workbook through CallContext
 * rather than cell values.
 */

const VALUE = cellError('#VALUE!');
const NA = cellError('#N/A');
const REF = cellError('#REF!');

/** The top-left cell of a reference argument; the error it is; null for anything else. */
function cellOf(arg: Arg | undefined): Area | CellError | null {
  if (arg instanceof RefValue) return arg.areas[0] ?? REF;
  const value = scalarArg(arg);
  return isCellError(value) ? value : null;
}

/** Where the closing `close` after `i` is, or the end of `text`. */
function skipTo(text: string, close: string, i: number): number {
  const end = text.indexOf(close, i + 1);
  return end < 0 ? text.length : end;
}

/** Splits a number format into its `;` sections, minding quotes, escapes and brackets. */
function sections(format: string): string[] {
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < format.length; i++) {
    const ch = format[i];
    if (ch === '"') i = skipTo(format, '"', i);
    else if (ch === '[') i = skipTo(format, ']', i);
    else if (ch === '\\' || ch === '_' || ch === '*') i++;
    else if (ch === ';') {
      parts.push(format.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(format.slice(start));
  return parts;
}

/** A format section without its literal text, padding, fills and bracketed parts. */
function bare(section: string): string {
  let out = '';
  for (let i = 0; i < section.length; i++) {
    const ch = section[i] ?? '';
    if (ch === '"') i = skipTo(section, '"', i);
    else if (ch === '[') i = skipTo(section, ']', i);
    else if (ch === '\\' || ch === '_' || ch === '*') i++;
    else out += ch;
  }
  return out;
}

/** CELL("format")'s code for a date or time format, from its letters. */
function dateCode(letters: string): string {
  const ampm = /am\/pm|a\/p/.test(letters);
  // Minutes are the m's after an h or before an s.
  const parts = letters
    .replace(/am\/pm|a\/p/g, '')
    .replace(/h+(\W*)m+/g, 'h$1')
    .replace(/m+(\W*)s/g, '$1s');
  const [y, m, d] = [parts.includes('y'), parts.includes('m'), parts.includes('d')];
  const mmm = parts.includes('mmm');
  if (y && m && d) return mmm ? 'D1' : 'D4';
  if (m && d) return mmm ? 'D2' : 'D5';
  if (y && m) return 'D3';
  if (y || m || d) return 'D4';
  if (parts.includes('s')) return ampm ? 'D6' : 'D8';
  return ampm ? 'D7' : 'D9';
}

/**
 * CELL("format"): G general, F fixed, `,` thousands, C currency, P
 * percent, S scientific, each with its decimals, or D1-D9 for dates and
 * times; `-` when negatives are in color and `()` when positives are in
 * parentheses.
 */
export function formatCode(numFmt: string): { code: string; color: boolean; parens: boolean } {
  const [first = '', negative = ''] = sections(numFmt);
  const text = bare(first);
  const lower = text.toLowerCase();
  const color = /\[(black|blue|cyan|green|magenta|red|white|yellow|color\s*\d+)\]/i.test(negative);
  const parens = text.includes('(');
  const decimals = /\.([0#?]*)/.exec(text)?.[1]?.length ?? 0;
  let code: string;
  if (lower.trim() === '' || lower.trim() === 'general' || text.includes('@')) code = 'G';
  else if (/[dmyhs]/.test(lower.replace(/am\/pm|a\/p/g, ''))) code = dateCode(lower);
  else if (text.includes('/')) code = 'G';
  else if (text.includes('%')) code = `P${decimals}`;
  else if (/e[+-]/i.test(text)) code = `S${decimals}`;
  else if (/[$€£¥]/.test(first.replace(/\[\$-[^\]]*\]/g, ''))) code = `C${decimals}`;
  else if (/[0#?],[0#?]/.test(text)) code = `,${decimals}`;
  else code = `F${decimals}`;
  return { code: code + (color ? '-' : '') + (parens ? '()' : ''), color, parens };
}

/** CELL("prefix"): the label prefix Lotus gave text of each alignment; "" for anything else. */
function prefix(look: CellLook): string {
  switch (look.hAlign) {
    case 'general':
    case 'left':
      return "'";
    case 'right':
      return '"';
    case 'center':
    case 'centerContinuous':
      return '^';
    case 'fill':
      return '\\';
    default:
      return '';
  }
}

function cell(info: string, area: Area, ctx: CallContext): Value {
  const { sheetId, top: row, left: col } = area;
  const look = () => ctx.cellLook(sheetId, row, col);
  switch (info) {
    case 'address': {
      const address = `$${columnName(col)}$${String(row + 1)}`;
      const name = sheetId === ctx.sheetId ? undefined : ctx.sheetName(sheetId);
      return name === undefined ? address : sheetPrefix(name) + address;
    }
    case 'col':
      return col + 1;
    case 'row':
      return row + 1;
    case 'contents':
      return ctx.cellValue(sheetId, row, col) ?? 0;
    case 'type': {
      const value = ctx.cellValue(sheetId, row, col);
      return value === null ? 'b' : typeof value === 'string' ? 'l' : 'v';
    }
    case 'filename':
      // A workbook in Nimbus has no file path; Excel gives "" until one is saved.
      return '';
    case 'format':
      return formatCode(look().numFmt).code;
    case 'color':
      return formatCode(look().numFmt).color ? 1 : 0;
    case 'parentheses':
      return formatCode(look().numFmt).parens ? 1 : 0;
    case 'prefix':
      return typeof ctx.cellValue(sheetId, row, col) === 'string' ? prefix(look()) : '';
    case 'protect':
      return look().locked ? 1 : 0;
    case 'width': {
      const { width, defaultWidth } = look();
      return new ArrayValue(1, 2, [Math.round(width), defaultWidth]);
    }
    default:
      return VALUE;
  }
}

/** INFO's answers that a browser can give; the rest are #N/A. */
function info(type: string, ctx: CallContext): Value {
  switch (type) {
    case 'numfile':
      return ctx.sheetIds().length;
    case 'recalc':
      return 'Automatic';
    case 'release':
      return '16.0';
    case 'system':
      return 'pcdos';
    case 'directory':
    case 'origin':
    case 'osversion':
      return NA;
    default:
      return VALUE;
  }
}

/** The 1-based tab position of a sheet. */
function sheetNumber(sheetId: number, ctx: CallContext): number | typeof NA {
  const index = ctx.sheetIds().indexOf(sheetId);
  return index < 0 ? NA : index + 1;
}

registerFunctions([
  {
    name: 'CELL',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'any'],
    call: ([type, ref], ctx) => {
      const text = scalarArg(type);
      if (typeof text !== 'string') return isCellError(text) ? text : VALUE;
      // Left out, Excel reports on the cell last changed; here, the calling cell.
      const { sheetId, row, col } = ctx;
      const here = { sheetId, top: row, left: col, bottom: row, right: col };
      const area = ref === undefined || ref === null ? here : (cellOf(ref) ?? VALUE);
      return isCellError(area) ? area : cell(text.toLowerCase(), area, ctx);
    },
  },
  {
    name: 'INFO',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    volatile: true,
    call: ([type], ctx) => {
      const text = scalarArg(type);
      return typeof text === 'string' ? info(text.toLowerCase(), ctx) : VALUE;
    },
  },
  {
    name: 'SHEET',
    minArgs: 0,
    maxArgs: 1,
    args: ['any'],
    call: ([arg], ctx) => {
      if (arg === undefined) return sheetNumber(ctx.sheetId, ctx);
      const area = cellOf(arg);
      if (isCellError(area)) return area;
      if (area) return sheetNumber(area.sheetId, ctx);
      const name = scalarArg(arg);
      const sheetId = typeof name === 'string' ? ctx.sheetNamed(name) : undefined;
      return sheetId === undefined ? NA : sheetNumber(sheetId, ctx);
    },
  },
  {
    name: 'SHEETS',
    minArgs: 0,
    maxArgs: 1,
    args: ['any'],
    call: ([arg], ctx) => {
      if (arg === undefined) return ctx.sheetIds().length;
      if (arg instanceof RefValue) return new Set(arg.areas.map((area) => area.sheetId)).size;
      const value = scalarArg(arg);
      return isCellError(value) ? value : REF;
    },
  },
  {
    name: 'ISFORMULA',
    minArgs: 1,
    maxArgs: 1,
    args: ['any'],
    call: ([arg], ctx) => {
      const area = cellOf(arg) ?? VALUE;
      if (isCellError(area)) return area;
      return ctx.formula(area.sheetId, area.top, area.left) !== undefined;
    },
  },
  {
    name: 'FORMULATEXT',
    minArgs: 1,
    maxArgs: 1,
    args: ['any'],
    call: ([arg], ctx) => {
      const area = cellOf(arg) ?? NA;
      if (isCellError(area)) return area;
      return ctx.formula(area.sheetId, area.top, area.left) ?? NA;
    },
  },
]);
