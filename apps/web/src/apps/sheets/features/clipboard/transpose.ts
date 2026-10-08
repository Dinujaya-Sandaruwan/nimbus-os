import { mapTree, type Node } from '../../shared/engine/ast';
import { parseFormula } from '../../shared/engine/parser';
import { printFormula } from '../../shared/engine/printer';
import { MAX_COLS, MAX_ROWS, type A1Ref } from '../../shared/model/address';

/**
 * A formula moved from `from` to `to` as Transpose moves
 * it: each relative reference keeps its distance from the cell but turned
 * on its side, so a reference to the cell on the left becomes one to the
 * cell above. References with a `$` stay; one turned off the sheet
 * becomes #REF!. Keeps a leading `=`.
 */
export function transposeFormula(
  formula: string,
  from: { row: number; col: number },
  to: { row: number; col: number },
): string {
  const equals = formula.startsWith('=');
  const parsed = parseFormula(equals ? formula.slice(1) : formula);
  if (!parsed.ok) return formula;
  const ast = mapTree(parsed.ast, (node): Node => {
    if (node.type !== 'ref' || node.ref.kind === 'rows' || node.ref.kind === 'cols') return node;
    const ref = turn(node.ref, from, to);
    return ref ? { ...node, ref } : { type: 'error', code: '#REF!' };
  });
  return ast === parsed.ast ? formula : (equals ? '=' : '') + printFormula(ast);
}

function turn(
  ref: A1Ref,
  from: { row: number; col: number },
  to: { row: number; col: number },
): A1Ref | undefined {
  const row = (abs: boolean, row: number, col: number) => (abs ? row : to.row + (col - from.col));
  const col = (abs: boolean, row: number, col: number) => (abs ? col : to.col + (row - from.row));
  // A corner turns as a whole only when both its halves are relative; else it just moves.
  const corner = (rowAbs: boolean, colAbs: boolean, r: number, c: number) =>
    rowAbs === colAbs
      ? { r: row(rowAbs, r, c), c: col(colAbs, r, c) }
      : {
          r: rowAbs ? r : r + to.row - from.row,
          c: colAbs ? c : c + to.col - from.col,
        };
  const a = corner(ref.topAbs, ref.leftAbs, ref.top, ref.left);
  const b = corner(ref.bottomAbs, ref.rightAbs, ref.bottom, ref.right);
  const top = Math.min(a.r, b.r);
  const bottom = Math.max(a.r, b.r);
  const left = Math.min(a.c, b.c);
  const right = Math.max(a.c, b.c);
  if (top < 0 || left < 0 || bottom >= MAX_ROWS || right >= MAX_COLS) return undefined;
  return { ...ref, top, bottom, left, right };
}
