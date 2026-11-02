import { mapTree } from '../../shared/engine/ast';
import { parseFormula } from '../../shared/engine/parser';
import { printFormula } from '../../shared/engine/printer';
import { tableNodeFromFile, tableNodeToFile } from '../../shared/engine/structured';
import {
  tableAt,
  type Table,
  type TableColumn,
  type TotalsFunction,
} from '../../shared/model/table';
import type { Workbook } from '../../shared/model/workbook';
import { readAutoFilter, writeAutoFilter } from '../../shared/ooxml/autoFilterXml';
import type {
  SheetReadContext,
  SheetWriteContext,
  XlsxExtension,
} from '../../shared/ooxml/extension';
import { readRef, readSortState, refAttr, writeSortState } from '../../shared/ooxml/sortStateXml';
import {
  attr,
  boolAttr,
  decodeXString,
  el,
  encodeXString,
  kid,
  kids,
  NS,
  numAttr,
  part,
  relAttr,
  text,
  textOf,
} from '../../shared/ooxml/xml';

const TABLE_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml';
const REL_TABLE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/table';

const TOTALS_FUNCTIONS: readonly TotalsFunction[] = [
  'sum',
  'min',
  'max',
  'average',
  'count',
  'countNums',
  'stdDev',
  'var',
  'custom',
];

/** `formula` (no `=`) with its structured references as a file keeps them, or as Sheets shows them. */
function convertTableRefs(formula: string, table: string | undefined, toFile: boolean): string {
  const parsed = parseFormula(formula);
  if (!parsed.ok) return formula;
  const ast = mapTree(parsed.ast, (node) => {
    if (node.type !== 'table') return node;
    return toFile ? tableNodeToFile(node, table) : tableNodeFromFile(node, table);
  });
  return ast === parsed.ast ? formula : printFormula(ast);
}

/** Each table's `id` in the file: its own, unless another table took it first. */
function fileIds(workbook: Workbook): Map<Table, number> {
  const ids = new Map<Table, number>();
  const used = new Set<number>();
  const tables = workbook.sheets.flatMap((sheet) => sheet.tables ?? []);
  for (const table of tables)
    if (!used.has(table.id) && table.id > 0) {
      ids.set(table, table.id);
      used.add(table.id);
    }
  let next = 1;
  for (const table of tables) {
    if (ids.has(table)) continue;
    while (used.has(next)) next++;
    ids.set(table, next);
    used.add(next);
  }
  return ids;
}

function writeColumn(column: TableColumn, table: string): string {
  return el(
    'tableColumn',
    {
      id: column.id,
      // A parser reads a line break in an attribute as a space, so Excel escapes it.
      name: encodeXString(column.name).replace(
        /[\t\n]/g,
        (ch) => `_x${ch.charCodeAt(0).toString(16).padStart(4, '0')}_`,
      ),
      totalsRowFunction: column.totalsFunction,
      totalsRowLabel: column.totalsFunction ? undefined : column.totalsLabel,
    },
    column.formula !== undefined &&
      el('calculatedColumnFormula', {}, text(convertTableRefs(column.formula, table, true))),
    column.totalsFunction === 'custom' &&
      column.totalsFormula !== undefined &&
      el('totalsRowFormula', {}, text(convertTableRefs(column.totalsFormula, table, true))),
  );
}

/** A table part (`xl/tables/tableN.xml`) as Excel writes it. */
export function writeTablePart(
  table: Table,
  id: number,
  addDxf: (markup: string) => number,
): string {
  const remembered = table.columns.some(
    (column) => column.totalsFunction !== undefined || column.totalsLabel !== undefined,
  );
  const { style } = table;
  return part(
    el(
      'table',
      {
        xmlns: NS.main,
        id,
        name: table.name,
        displayName: table.name,
        ref: refAttr(table.range),
        headerRowCount: table.headerRow ? undefined : 0,
        totalsRowCount: table.totalsRow ? 1 : undefined,
        totalsRowShown: table.totalsRow || remembered ? undefined : false,
        comment: table.comment,
      },
      table.autoFilter && writeAutoFilter(table.autoFilter, addDxf),
      table.sort && writeSortState(table.sort, addDxf),
      el(
        'tableColumns',
        { count: table.columns.length },
        table.columns.map((column) => writeColumn(column, table.name)),
      ),
      el('tableStyleInfo', {
        name: style.name ?? undefined,
        showFirstColumn: style.firstColumn,
        showLastColumn: style.lastColumn,
        showRowStripes: style.bandedRows,
        showColumnStripes: style.bandedColumns,
      }),
    ),
  );
}

function readColumn(node: Element, index: number, table: string): TableColumn {
  const column: TableColumn = {
    id: numAttr(node, 'id') ?? index + 1,
    name: decodeXString(attr(node, 'name') ?? `Column${String(index + 1)}`),
  };
  const fn = attr(node, 'totalsRowFunction') as TotalsFunction | null;
  if (fn && TOTALS_FUNCTIONS.includes(fn)) column.totalsFunction = fn;
  const label = attr(node, 'totalsRowLabel');
  if (label !== null && !column.totalsFunction) column.totalsLabel = label;
  const formula = kid(node, 'calculatedColumnFormula');
  if (formula) column.formula = convertTableRefs(textOf(formula).replace(/^=/, ''), table, false);
  const totals = kid(node, 'totalsRowFormula');
  if (totals && column.totalsFunction === 'custom')
    column.totalsFormula = convertTableRefs(textOf(totals).replace(/^=/, ''), table, false);
  return column;
}

/** A table part's `<table>`, or undefined when it's unreadable. */
export function readTablePart(root: Element, dxfs: readonly Element[]): Table | undefined {
  const range = readRef(attr(root, 'ref'));
  const name = attr(root, 'displayName') ?? attr(root, 'name');
  if (!range || !name) return undefined;
  const info = kid(root, 'tableStyleInfo');
  const table: Table = {
    id: numAttr(root, 'id') ?? 0,
    name,
    range,
    headerRow: (numAttr(root, 'headerRowCount') ?? 1) > 0,
    totalsRow: (numAttr(root, 'totalsRowCount') ?? 0) > 0,
    columns: kids(kid(root, 'tableColumns'), 'tableColumn').map((node, i) =>
      readColumn(node, i, name),
    ),
    style: {
      name: attr(info, 'name'),
      firstColumn: boolAttr(info, 'showFirstColumn', false),
      lastColumn: boolAttr(info, 'showLastColumn', false),
      bandedRows: boolAttr(info, 'showRowStripes', false),
      bandedColumns: boolAttr(info, 'showColumnStripes', false),
    },
  };
  const comment = attr(root, 'comment');
  if (comment !== null) table.comment = comment;
  const filter = kid(root, 'autoFilter');
  const autoFilter = filter && readAutoFilter(filter, dxfs);
  if (autoFilter) table.autoFilter = autoFilter;
  const sortState = kid(root, 'sortState');
  const sort = sortState && readSortState(sortState, dxfs);
  if (sort) table.sort = sort;
  return table;
}

function writeTableParts(ctx: SheetWriteContext): string | undefined {
  const tables = ctx.sheet.tables ?? [];
  if (tables.length === 0) return undefined;
  const ids = fileIds(ctx.workbook);
  const parts = tables.map((table) => {
    const path = ctx.pkg.freePath('xl/tables/table', '.xml');
    ctx.pkg.addPart(
      path,
      TABLE_TYPE,
      writeTablePart(table, ids.get(table) ?? table.id, ctx.addDxf),
    );
    return el('tablePart', { 'r:id': ctx.addRel(REL_TABLE, path) });
  });
  return el('tableParts', { count: parts.length }, parts);
}

function readTableParts(elements: Element[], ctx: SheetReadContext): void {
  const tables: Table[] = [];
  for (const node of elements.flatMap((element) => kids(element, 'tablePart'))) {
    const rel = ctx.rels.get(relAttr(node) ?? '');
    const root = rel && ctx.pkg.xml(rel.target)?.documentElement;
    const table = root && readTablePart(root, ctx.dxfs);
    if (table) tables.push(table);
  }
  if (tables.length) ctx.sheet.tables = [...(ctx.sheet.tables ?? []), ...tables];
}

/**
 * Formulas as Sheets shows them once the tables are known: a cell's
 * references to its own table lose the table's name, and
 * `[[#This Row],[Sales]]` becomes `[@Sales]`.
 */
function showTableRefs(workbook: Workbook): void {
  for (const sheet of workbook.sheets)
    for (const [row, cols] of sheet.cells)
      for (const [col, cell] of cols) {
        if (!cell.formula?.includes('[')) continue;
        const own = tableAt(sheet.tables, row, col)?.name;
        cols.set(col, { ...cell, formula: convertTableRefs(cell.formula, own, false) });
      }
  workbook.names = workbook.names.map((name) =>
    name.formula.includes('[')
      ? { ...name, formula: convertTableRefs(name.formula, undefined, false) }
      : name,
  );
}

/**
 * Tables in `.xlsx` files: each sheet's `<tableParts>` and the
 * `xl/tables/tableN.xml` parts they point at (range, header and total
 * rows, columns with their totals and calculated formulas, filter, sort
 * and style), ids kept unique across the workbook. Reading also turns
 * cell formulas' structured references into the form Sheets shows.
 */
export const tablesXlsx: XlsxExtension = {
  name: 'tables',
  worksheet: {
    tableParts: { read: readTableParts, write: writeTableParts },
  },
  readPackage: (ctx) => showTableRefs(ctx.workbook),
};
