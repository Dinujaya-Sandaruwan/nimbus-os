import { mapTree } from './ast';
import { parseFormula } from './parser';
import { printFormula } from './printer';
import { parseTableSpec, printTableSpec } from './structured';

/** A table renamed, or one of its columns. */
export interface TableRename {
  /** The table's name before the change. */
  table: string;
  /** Its new name, when the table is renamed. */
  name?: string;
  /** A column renamed. */
  column?: { from: string; to: string };
}

const same = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();

/**
 * A formula (without `=`) with its structured references following a
 * renamed table or column, as Excel rewrites them. `own` is the table
 * holding the formula, which its unqualified references (`[@Sales]`) are
 * to. Comes back as it was when nothing in it changes.
 */
export function renameInFormula(formula: string, own: string | undefined, rename: TableRename) {
  const parsed = parseFormula(formula);
  if (!parsed.ok) return formula;
  const ast = mapTree(parsed.ast, (node) => {
    if (node.type === 'name')
      return rename.name !== undefined && node.sheet === undefined && same(node.name, rename.table)
        ? { ...node, name: rename.name }
        : node;
    if (node.type !== 'table') return node;
    const target = node.table || own;
    if (target === undefined || !same(target, rename.table)) return node;
    let next = node;
    if (rename.name !== undefined && node.table) next = { ...next, table: rename.name };
    const spec = rename.column && parseTableSpec(node.spec);
    if (spec && rename.column) {
      const { from, to } = rename.column;
      const first = spec.first !== undefined && same(spec.first, from) ? to : spec.first;
      const last = spec.last !== undefined && same(spec.last, from) ? to : spec.last;
      if (first !== spec.first || last !== spec.last)
        next = { ...next, spec: printTableSpec({ ...spec, first, last }) };
    }
    return next;
  });
  return ast === parsed.ast ? formula : printFormula(ast);
}
