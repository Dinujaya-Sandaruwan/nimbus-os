import type { RangeRef } from '../model/address';
import type { Table } from '../model/table';
import { cellError, isCellError, type CellError } from '../model/values';

import type { TableNode } from './ast';
import type { Area } from './calcValues';

/**
 * Structured references, as `Table1[Sales]` or `[@Sales]`: what their
 * bracketed part asks for, the cells that is in a table, and the forms
 * Excel shows and saves them in.
 */

/** A special item of a structured reference: `#All`, `#Data`, `#Headers`, `#Totals`, `#This Row`. */
export type TableItem = 'all' | 'data' | 'headers' | 'totals' | 'thisRow';

/** A structured reference's bracketed part, read. */
export interface TableSpec {
  /** The special items, in the order written; none means the data rows. */
  items: TableItem[];
  /** The column, or the first of a column range; none means every column. */
  first?: string;
  /** The last column of a range like `[[Jan]:[Mar]]`. */
  last?: string;
  /** Written with `@`, as `[@Sales]`, rather than `[[#This Row],[Sales]]`. */
  at?: boolean;
}

/** What a structured reference needs to know of a table. */
export interface TableInfo {
  sheetId: number;
  name: string;
  /** The whole table, header and total rows included. */
  area: RangeRef;
  headerRow: boolean;
  totalsRow: boolean;
  /** The column names, left to right. */
  columns: readonly string[];
}

const REF = cellError('#REF!');
const VALUE = cellError('#VALUE!');

const KEYWORDS: Record<string, TableItem> = {
  '#ALL': 'all',
  '#DATA': 'data',
  '#HEADERS': 'headers',
  '#TOTALS': 'totals',
  '#THIS ROW': 'thisRow',
};

const KEYWORD_TEXT: Record<TableItem, string> = {
  all: '#All',
  data: '#Data',
  headers: '#Headers',
  totals: '#Totals',
  thisRow: '#This Row',
};

/** A column name as written in brackets: `'` escapes the next character. */
function unescape(text: string): string {
  return text.replace(/'(.)/gs, '$1');
}

/** A column name with Excel's escapes, for writing inside brackets. */
export function escapeColumn(name: string): string {
  return name.replace(/['[\]#]/g, "'$&");
}

/**
 * Whether a column name needs brackets of its own after `@` or among
 * other items, as `[@[Unit Price]]`: Excel's list of characters that do.
 */
export function columnNeedsBrackets(name: string): boolean {
  return /[\s,:.[\]#'"{}$^&*+=\-<>/@!()%?;`~|\\]/.test(name);
}

/** Splits `[a],[b]:[c]` into its bracket groups and separators; undefined when malformed. */
function groups(text: string): { body: string; sep: string }[] | undefined {
  const out: { body: string; sep: string }[] = [];
  let i = 0;
  let sep = '';
  for (;;) {
    while (i < text.length && /\s/.test(text.charAt(i))) i++;
    if (i >= text.length) return out.length ? out : undefined;
    if (text.charAt(i) !== '[') return undefined;
    let j = i + 1;
    for (; j < text.length && text.charAt(j) !== ']'; j++) if (text.charAt(j) === "'") j++;
    if (j >= text.length) return undefined;
    out.push({ body: text.slice(i + 1, j), sep });
    i = j + 1;
    while (i < text.length && /\s/.test(text.charAt(i))) i++;
    if (i >= text.length) return out;
    sep = text.charAt(i);
    if (sep !== ',' && sep !== ':') return undefined;
    i++;
  }
}

function keyword(body: string): TableItem | undefined {
  return body.startsWith('#') ? KEYWORDS[body.toUpperCase().replace(/\s+/g, ' ')] : undefined;
}

/** Fills `spec`'s items and columns from bracket groups; false when they don't make sense. */
function readGroups(list: { body: string; sep: string }[], spec: TableSpec): boolean {
  for (const { body, sep } of list) {
    const item = keyword(body.trim());
    if (item) {
      if (sep === ':' || spec.first !== undefined) return false;
      spec.items.push(item);
    } else if (sep === ':') {
      if (spec.first === undefined || spec.last !== undefined) return false;
      spec.last = unescape(body);
    } else {
      if (spec.first !== undefined) return false;
      spec.first = unescape(body);
    }
  }
  return true;
}

/**
 * Reads a structured reference's bracketed part (`[Sales]`, `[@Sales]`,
 * `[[#Headers],[Sales]]`, `[[Jan]:[Mar]]`, `[]`); undefined when Excel
 * wouldn't take it.
 */
export function parseTableSpec(text: string): TableSpec | undefined {
  if (!text.startsWith('[') || !text.endsWith(']')) return undefined;
  const inner = text.slice(1, -1);
  const spec: TableSpec = { items: [] };
  const trimmed = inner.trim();
  if (trimmed.startsWith('@')) {
    spec.items.push('thisRow');
    spec.at = true;
    const rest = trimmed.slice(1).trim();
    if (rest === '') return spec;
    if (!rest.startsWith('[')) {
      spec.first = unescape(rest);
      return spec;
    }
    const list = groups(rest);
    return list && readGroups(list, spec) && spec.first !== undefined ? spec : undefined;
  }
  if (trimmed.startsWith('[')) {
    const list = groups(trimmed);
    return list && readGroups(list, spec) ? spec : undefined;
  }
  const item = keyword(trimmed);
  if (item) spec.items.push(item);
  else if (inner !== '') spec.first = unescape(inner);
  return spec;
}

/** One of `columns` called `name`, any case; -1 when none is. */
function columnIndex(columns: readonly string[], name: string): number {
  const key = name.toUpperCase();
  return columns.findIndex((column) => column.toUpperCase() === key);
}

/** The rows a spec's items cover, or the error they give. */
function itemRows(
  table: TableInfo,
  items: readonly TableItem[],
  row: number,
): { top: number; bottom: number } | CellError {
  const { area } = table;
  const dataTop = area.top + (table.headerRow ? 1 : 0);
  const dataBottom = area.bottom - (table.totalsRow ? 1 : 0);
  const has = new Set(items);
  if (has.has('all')) return { top: area.top, bottom: area.bottom };
  if (has.has('thisRow')) {
    if (has.size > 1) return REF;
    return row < dataTop || row > dataBottom ? VALUE : { top: row, bottom: row };
  }
  const headers = has.has('headers');
  const totals = has.has('totals');
  const data = has.has('data') || (!headers && !totals);
  if ((headers && !table.headerRow) || (totals && !table.totalsRow)) return REF;
  // Headers with totals but not the data between them isn't one area.
  if (headers && totals && !data) return REF;
  const top = headers ? area.top : data ? dataTop : area.bottom;
  const bottom = totals ? area.bottom : data ? dataBottom : area.top;
  return top > bottom ? REF : { top, bottom };
}

/**
 * The cells a structured reference covers in `table`, from a formula on
 * row `row` (for `#This Row`): #REF! for a header or total row the table
 * hasn't, or a column it hasn't; #VALUE! for `#This Row` off its data rows.
 */
export function resolveTableSpec(table: TableInfo, spec: TableSpec, row: number): Area | CellError {
  const rows = itemRows(table, spec.items, row);
  if (isCellError(rows)) return rows;
  let left = table.area.left;
  let right = table.area.right;
  if (spec.first !== undefined) {
    const first = columnIndex(table.columns, spec.first);
    const last = spec.last === undefined ? first : columnIndex(table.columns, spec.last);
    if (first < 0 || last < 0) return REF;
    left = table.area.left + Math.min(first, last);
    right = table.area.left + Math.max(first, last);
  }
  return { sheetId: table.sheetId, top: rows.top, bottom: rows.bottom, left, right };
}

/** A column name, or range of them, as a bracket group: `[Sales]`, `[Jan]:[Mar]`. */
function columnGroups(spec: TableSpec): string {
  if (spec.first === undefined) return '';
  const first = `[${escapeColumn(spec.first)}]`;
  return spec.last === undefined ? first : `${first}:[${escapeColumn(spec.last)}]`;
}

/**
 * A spec written out, in the `@` form when `at` is set (as Excel shows
 * `#This Row`) or the long form (as it saves it).
 */
export function printTableSpec(spec: TableSpec): string {
  const thisRowOnly = spec.items.length === 1 && spec.items[0] === 'thisRow';
  if (spec.at && thisRowOnly) {
    if (spec.first === undefined) return '[@]';
    if (spec.last === undefined && !columnNeedsBrackets(spec.first))
      return `[@${escapeColumn(spec.first)}]`;
    return `[@${columnGroups(spec)}]`;
  }
  const parts = spec.items.map((item) => `[${KEYWORD_TEXT[item]}]`);
  if (spec.first !== undefined) parts.push(columnGroups(spec));
  if (parts.length === 0) return '[]';
  if (parts.length === 1 && spec.last === undefined) return parts.join('');
  return `[${parts.join(',')}]`;
}

/**
 * A structured reference as Excel saves it: always naming its table
 * (`tableName`, the one holding the formula, when it doesn't) and with
 * `[[#This Row],[Sales]]` for `[@Sales]`. Others come back as they were.
 */
export function tableNodeToFile(node: TableNode, tableName: string | undefined): TableNode {
  const table = node.table === '' ? (tableName ?? '') : node.table;
  const spec = parseTableSpec(node.spec);
  if (!spec?.at) return table === node.table ? node : { ...node, table };
  return { ...node, table, spec: printTableSpec({ ...spec, at: false }) };
}

/**
 * A saved structured reference as Excel shows it: `[@Sales]` for
 * `[[#This Row],[Sales]]`, without its table's name when the formula is
 * in that table (`tableName`).
 */
export function tableNodeFromFile(node: TableNode, tableName: string | undefined): TableNode {
  const own = tableName?.toUpperCase() === node.table.toUpperCase();
  const table = own ? '' : node.table;
  const spec = parseTableSpec(node.spec);
  if (spec?.items.length !== 1 || spec.items[0] !== 'thisRow' || spec.at)
    return table === node.table ? node : { ...node, table };
  return { ...node, table, spec: printTableSpec({ ...spec, at: true }) };
}

/**
 * Of `tables`, the one called `name` (any case), or with no name the one
 * on sheet `sheetId` holding row `row`, column `col`: how hosts answer
 * EvalHost.table.
 */
export function pickTable(
  tables: readonly TableInfo[],
  name: string | undefined,
  sheetId: number,
  row: number,
  col: number,
): TableInfo | undefined {
  if (name !== undefined) {
    const key = name.toUpperCase();
    return tables.find((table) => table.name.toUpperCase() === key);
  }
  return tables.find(
    ({ sheetId: id, area }) =>
      id === sheetId &&
      row >= area.top &&
      row <= area.bottom &&
      col >= area.left &&
      col <= area.right,
  );
}

/** What structured references need of a table on sheet `sheetId`. */
export function tableInfo(sheetId: number, table: Table): TableInfo {
  return {
    sheetId,
    name: table.name,
    area: table.range,
    headerRow: table.headerRow,
    totalsRow: table.totalsRow,
    columns: table.columns.map((column) => column.name),
  };
}
