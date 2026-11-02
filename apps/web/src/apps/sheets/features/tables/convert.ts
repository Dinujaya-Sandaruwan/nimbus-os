import { mapTree, type Node } from '../../shared/engine/ast';
import { isCellError } from '../../shared/model/values';
import { parseFormula } from '../../shared/engine/parser';
import { printFormula } from '../../shared/engine/printer';
import { parseTableSpec, resolveTableSpec, tableInfo } from '../../shared/engine/structured';
import { tableAt, type Table } from '../../shared/model/table';
import type { DefinedName, Workbook } from '../../shared/model/workbook';

import type { CellWrite } from './edits';

/** A cell edit on a given sheet. */
export interface SheetCellWrite extends CellWrite {
  sheetId: number;
}

/** What Convert to Range changes across the workbook. */
export interface ConvertPlan {
  /** Formulas that referred to the table, now with A1 references. */
  cells: SheetCellWrite[];
  /** The workbook's names, rewritten the same way. */
  names: DefinedName[];
  /** Each sheet's tables after: the converted one gone, the others' formulas rewritten. */
  tables: { sheetId: number; tables: Table[] }[];
}

/**
 * `formula` (no `=`) with structured references to `table` (on sheet
 * `sheetName`) as A1 references, as Convert to Range leaves them:
 * `$B$2:$B$10` for a column, `$B2` for `[@Sales]` in row 2. `own` is the
 * table holding the formula, which unqualified references mean; `at` is
 * where the formula sits. Unchanged when nothing refers to the table.
 */
export function tableRefsToA1(
  formula: string,
  table: Table,
  sheetId: number,
  sheetName: string,
  own: string | undefined,
  at: { sheet: string; row: number },
): string {
  const parsed = parseFormula(formula);
  if (!parsed.ok) return formula;
  const info = tableInfo(sheetId, table);
  const key = table.name.toUpperCase();
  const ast = mapTree(parsed.ast, (node): Node => {
    const name =
      node.type === 'table'
        ? node.table
        : node.type === 'name' && !node.sheet
          ? node.name
          : undefined;
    if (name === undefined) return node;
    const target = name === '' ? own : name;
    if (target?.toUpperCase() !== key) return node;
    const spec = node.type === 'table' ? parseTableSpec(node.spec) : { items: [] };
    if (!spec) return { type: 'error', code: '#REF!' };
    const area = resolveTableSpec(info, spec, at.row);
    if (isCellError(area)) return { type: 'error', code: area.error };
    const thisRow = spec.items.includes('thisRow');
    const cell = area.top === area.bottom && area.left === area.right;
    return {
      type: 'ref',
      ...(at.sheet === sheetName ? {} : { sheet: sheetName }),
      ref: {
        top: area.top,
        left: area.left,
        bottom: area.bottom,
        right: area.right,
        kind: cell ? 'cell' : 'area',
        topAbs: !thisRow,
        bottomAbs: !thisRow,
        leftAbs: true,
        rightAbs: true,
      },
    };
  });
  return ast === parsed.ast ? formula : printFormula(ast);
}

/**
 * Table Design > Convert to Range: the table goes, and every formula
 * that referred to it by name, in cells, names and other tables, takes
 * A1 references instead. The cells keep their values (and, applied by
 * the caller, the table style's look).
 */
export function planConvertToRange(workbook: Workbook, table: Table): ConvertPlan | undefined {
  const home = workbook.sheets.find((sheet) => sheet.tables?.includes(table));
  if (!home) return undefined;
  const plan: ConvertPlan = { cells: [], names: [], tables: [] };
  for (const sheet of workbook.sheets) {
    const rewrite = (formula: string, own: string | undefined, row: number) =>
      tableRefsToA1(formula, table, home.id, home.name, own, { sheet: sheet.name, row });
    for (const [row, cols] of sheet.cells)
      for (const [col, cell] of cols) {
        if (cell.formula === undefined) continue;
        const own = tableAt(sheet.tables, row, col)?.name;
        const formula = rewrite(cell.formula, own, row);
        if (formula !== cell.formula)
          plan.cells.push({ sheetId: sheet.id, row, col, input: { formula } });
      }
    if (!sheet.tables?.length) continue;
    const tables = sheet.tables
      .filter((other) => other !== table)
      .map((other) => ({
        ...other,
        columns: other.columns.map((column) => {
          const next = { ...column };
          if (column.formula !== undefined) next.formula = rewrite(column.formula, other.name, -1);
          if (column.totalsFormula !== undefined)
            next.totalsFormula = rewrite(column.totalsFormula, other.name, -1);
          return next;
        }),
      }));
    plan.tables.push({ sheetId: sheet.id, tables });
  }
  plan.names = workbook.names.map((name) => {
    const formula = tableRefsToA1(name.formula, table, home.id, home.name, undefined, {
      sheet: '',
      row: -1,
    });
    return formula === name.formula ? name : { ...name, formula };
  });
  return plan;
}
