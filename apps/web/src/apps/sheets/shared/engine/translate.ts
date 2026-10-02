import { MAX_COLS, MAX_ROWS, type A1Ref } from '../model/address';

import { mapTree, type Node } from './ast';
import { parseFormula } from './parser';
import { printFormula } from './printer';

const REF_ERROR: Node = { type: 'error', code: '#REF!' };

/**
 * A formula as copied `dRow` rows down and `dCol` columns across (negative
 * for up and left): references without `$` shift with it, those with stay.
 * A reference shifted off the sheet becomes #REF!, as when Excel pastes it.
 * Keeps a leading `=`; text that isn't a formula comes back as it was.
 */
export function translateFormula(formula: string, dRow: number, dCol: number): string {
  const equals = formula.startsWith('=');
  const parsed = parseFormula(equals ? formula.slice(1) : formula);
  if (!parsed.ok || (dRow === 0 && dCol === 0)) return formula;
  const ast = translateTree(parsed.ast, dRow, dCol);
  if (ast === parsed.ast) return formula;
  return (equals ? '=' : '') + printFormula(ast);
}

/**
 * A parsed formula as copied `dRow` rows down and `dCol` columns across,
 * as translateFormula does it; the same node when nothing moves.
 */
export function translateTree(ast: Node, dRow: number, dCol: number): Node {
  if (dRow === 0 && dCol === 0) return ast;
  return mapTree(ast, (node) => {
    if (node.type !== 'ref') return node;
    const ref = translateRef(node.ref, dRow, dCol);
    if (!ref) return REF_ERROR;
    return ref === node.ref ? node : { ...node, ref };
  });
}

function translateRef(ref: A1Ref, dRow: number, dCol: number): A1Ref | undefined {
  const rows = ref.kind !== 'cols';
  const cols = ref.kind !== 'rows';
  const top = rows && !ref.topAbs ? ref.top + dRow : ref.top;
  const bottom = rows && !ref.bottomAbs ? ref.bottom + dRow : ref.bottom;
  const left = cols && !ref.leftAbs ? ref.left + dCol : ref.left;
  const right = cols && !ref.rightAbs ? ref.right + dCol : ref.right;
  if (top === ref.top && bottom === ref.bottom && left === ref.left && right === ref.right)
    return ref;
  if (Math.min(top, bottom, left, right) < 0) return undefined;
  if (Math.max(top, bottom) >= MAX_ROWS || Math.max(left, right) >= MAX_COLS) return undefined;
  // A mixed reference like A$1:A5 copied far enough down turns inside out; Excel swaps the ends.
  return top <= bottom && left <= right
    ? { ...ref, top, bottom, left, right }
    : {
        ...ref,
        top: Math.min(top, bottom),
        bottom: Math.max(top, bottom),
        left: Math.min(left, right),
        right: Math.max(left, right),
        topAbs: top <= bottom ? ref.topAbs : ref.bottomAbs,
        bottomAbs: top <= bottom ? ref.bottomAbs : ref.topAbs,
        leftAbs: left <= right ? ref.leftAbs : ref.rightAbs,
        rightAbs: left <= right ? ref.rightAbs : ref.leftAbs,
      };
}
