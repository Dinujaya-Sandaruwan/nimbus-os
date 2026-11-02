import type { A1Ref } from '../model/address';
import type { CellError, ErrorCode } from '../model/values';

/**
 * The syntax tree of a formula, as parser.ts reads it and printer.ts spells
 * it back. References keep the sheet names written in the formula; the
 * engine resolves them to sheets when it calculates.
 */
export type Node =
  | NumberNode
  | StringNode
  | BoolNode
  | ErrorNode
  | RefNode
  | NameNode
  | CallNode
  | InvokeNode
  | UnaryNode
  | PercentNode
  | BinaryNode
  | ParenNode
  | ArrayNode
  | SpillNode
  | TableNode
  | MissingNode;

export interface NumberNode {
  type: 'number';
  value: number;
}

export interface StringNode {
  type: 'string';
  value: string;
}

export interface BoolNode {
  type: 'bool';
  value: boolean;
}

/** An error literal, as `#N/A`; also what a deleted reference becomes (`#REF!`). */
export interface ErrorNode {
  type: 'error';
  code: ErrorCode;
}

/** A cell, area, whole columns or rows, maybe on another sheet or sheets (3D). */
export interface RefNode {
  type: 'ref';
  sheet?: string;
  /** The last sheet of a 3D reference, as Sheet3 in `Sheet1:Sheet3!A1`. */
  sheetEnd?: string;
  ref: A1Ref;
}

/** A defined name, LET variable or (later) LAMBDA parameter; `sheet` for `Sheet1!Name`. */
export interface NameNode {
  type: 'name';
  name: string;
  sheet?: string;
}

/**
 * A function call; `name` is upper case, without `_xlfn.` and similar
 * prefixes. A name that isn't a worksheet function calls the LAMBDA a LET
 * variable, parameter or defined name of that name holds.
 */
export interface CallNode {
  type: 'call';
  name: string;
  args: Node[];
}

/** A call of the LAMBDA another expression gives, as `LAMBDA(x,x+1)(2)`. */
export interface InvokeNode {
  type: 'invoke';
  callee: Node;
  args: Node[];
}

/** `-x`, `+x`, or `@x` (implicit intersection). */
export interface UnaryNode {
  type: 'unary';
  op: '-' | '+' | '@';
  operand: Node;
}

export interface PercentNode {
  type: 'percent';
  operand: Node;
}

/**
 * The binary operators. `:` is the range operator, ` ` intersection and `,`
 * union (only inside parentheses, since a comma separates arguments).
 */
export type BinaryOp =
  ':' | ' ' | ',' | '^' | '*' | '/' | '+' | '-' | '&' | '=' | '<>' | '<' | '>' | '<=' | '>=';

export interface BinaryNode {
  type: 'binary';
  op: BinaryOp;
  left: Node;
  right: Node;
}

/** Parentheses the user wrote, kept so the formula prints as typed. */
export interface ParenNode {
  type: 'paren';
  inner: Node;
}

/** A constant in an array literal. */
export type ArrayItem = number | string | boolean | CellError;

/** An array constant, as `{1,2;3,4}`: rows of equal length. */
export interface ArrayNode {
  type: 'array';
  rows: ArrayItem[][];
}

/** A spill reference, `A1#`: the whole array the formula in A1 spilled. */
export interface SpillNode {
  type: 'spill';
  ref: RefNode;
}

/** A structured reference, as `Table1[Sales]`; kept as written until tables arrive. */
export interface TableNode {
  type: 'table';
  table: string;
  /** The bracketed part, as `[Sales]` or `[[#Headers],[Sales]]`. */
  spec: string;
}

/** An argument left out, as the middle one of `IF(A1,,2)`. */
export interface MissingNode {
  type: 'missing';
}

/** Visits every node of a tree, parents before children. */
export function walk(node: Node, visit: (node: Node) => void): void {
  visit(node);
  switch (node.type) {
    case 'call':
      for (const arg of node.args) walk(arg, visit);
      break;
    case 'invoke':
      walk(node.callee, visit);
      for (const arg of node.args) walk(arg, visit);
      break;
    case 'unary':
    case 'percent':
      walk(node.operand, visit);
      break;
    case 'binary':
      walk(node.left, visit);
      walk(node.right, visit);
      break;
    case 'paren':
      walk(node.inner, visit);
      break;
    case 'spill':
      walk(node.ref, visit);
      break;
    default:
      break;
  }
}

/**
 * A copy of a tree with `fn` applied bottom-up: children first, then the
 * node with its new children. Nodes `fn` returns unchanged are reused.
 */
export function mapTree(node: Node, fn: (node: Node) => Node): Node {
  switch (node.type) {
    case 'call': {
      const args = node.args.map((arg) => mapTree(arg, fn));
      return fn(args.every((arg, i) => arg === node.args[i]) ? node : { ...node, args });
    }
    case 'invoke': {
      const callee = mapTree(node.callee, fn);
      const args = node.args.map((arg) => mapTree(arg, fn));
      const same = callee === node.callee && args.every((arg, i) => arg === node.args[i]);
      return fn(same ? node : { ...node, callee, args });
    }
    case 'unary':
    case 'percent': {
      const operand = mapTree(node.operand, fn);
      return fn(operand === node.operand ? node : { ...node, operand });
    }
    case 'binary': {
      const left = mapTree(node.left, fn);
      const right = mapTree(node.right, fn);
      return fn(left === node.left && right === node.right ? node : { ...node, left, right });
    }
    case 'paren': {
      const inner = mapTree(node.inner, fn);
      return fn(inner === node.inner ? node : { ...node, inner });
    }
    case 'spill': {
      const ref = mapTree(node.ref, fn);
      if (ref === node.ref) return fn(node);
      // A spill reference whose cell was deleted becomes the error itself.
      return fn(ref.type === 'ref' ? { ...node, ref } : ref);
    }
    default:
      return fn(node);
  }
}
