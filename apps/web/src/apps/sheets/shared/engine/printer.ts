import { formatA1, sheetPrefix } from '../model/address';
import { isCellError } from '../model/values';

import type { ArrayItem, Node } from './ast';
import { numberToText } from './numberText';

function printItem(item: ArrayItem): string {
  if (typeof item === 'number') return numberToText(item);
  if (typeof item === 'boolean') return item ? 'TRUE' : 'FALSE';
  if (isCellError(item)) return item.error;
  return printString(item);
}

function printString(text: string): string {
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * Spells a syntax tree as formula text, without the leading `=`: function
 * names and references upper case, numbers as Excel shows them, and the
 * user's parentheses kept. Spacing isn't kept, except the space that is
 * the intersection operator.
 */
export function printFormula(node: Node): string {
  switch (node.type) {
    case 'number':
      return numberToText(node.value);
    case 'string':
      return printString(node.value);
    case 'bool':
      return node.value ? 'TRUE' : 'FALSE';
    case 'error':
      return node.code;
    case 'ref':
      return (
        (node.sheet === undefined ? '' : sheetPrefix(node.sheet, node.sheetEnd)) +
        formatA1(node.ref)
      );
    case 'name':
      return (node.sheet === undefined ? '' : sheetPrefix(node.sheet)) + node.name;
    case 'call':
      return `${node.name}(${node.args.map(printFormula).join(',')})`;
    case 'invoke':
      return `${printFormula(node.callee)}(${node.args.map(printFormula).join(',')})`;
    case 'unary':
      return node.op + printFormula(node.operand);
    case 'percent':
      return `${printFormula(node.operand)}%`;
    case 'binary':
      return printFormula(node.left) + node.op + printFormula(node.right);
    case 'paren':
      return `(${printFormula(node.inner)})`;
    case 'array':
      return `{${node.rows.map((row) => row.map(printItem).join(',')).join(';')}}`;
    case 'spill':
      return `${printFormula(node.ref)}#`;
    case 'table':
      return node.table + node.spec;
    case 'missing':
      return '';
  }
}
