import { mapTree, type Node } from '../../../shared/engine/ast';
import { parseFormula } from '../../../shared/engine/parser';
import { printFormula } from '../../../shared/engine/printer';

/**
 * A formula as a file stores it, as the model keeps it. The parser drops
 * the prefixes on newer functions (`_xlfn.XLOOKUP`, `_xlfn._xlws.FILTER`);
 * here `_xlfn.SINGLE(x)` becomes `@x`, `_xlfn.ANCHORARRAY(A1)` becomes
 * `A1#`, and LET and LAMBDA's `_xlpm.` parameters lose theirs. A formula
 * the parser can't read is kept as it is, so it's saved back unchanged.
 */
export function formulaFromFile(text: string): string {
  const source = text.startsWith('=') ? text.slice(1) : text;
  const parsed = parseFormula(source);
  return parsed.ok ? printFormula(mapTree(parsed.ast, fromFile)) : source;
}

function fromFile(node: Node): Node {
  if (node.type === 'call' && node.args.length === 1) {
    const [arg] = node.args as [Node];
    if (node.name === 'SINGLE')
      return { type: 'unary', op: '@', operand: isAtom(arg) ? arg : { type: 'paren', inner: arg } };
    if (node.name === 'ANCHORARRAY' && arg.type === 'ref') return { type: 'spill', ref: arg };
  }
  if (node.type === 'name' && /^_xlpm\./i.test(node.name))
    return { ...node, name: node.name.slice('_xlpm.'.length) };
  return node;
}

/** Whether a node prints as one unit an operator can't split. */
export const isAtom = (node: Node): boolean =>
  node.type === 'ref' ||
  node.type === 'name' ||
  node.type === 'call' ||
  node.type === 'paren' ||
  node.type === 'spill' ||
  node.type === 'table';
