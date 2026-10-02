import { isCellError } from '../model/values';

import type { Node } from './ast';
import { RefValue, type Value } from './calcValues';
import type { CellAddress, Engine } from './engine';
import { valueText } from './evaluate';
import { parseFormula } from './parser';
import { printFormula } from './printer';

/**
 * Evaluate Formula: a formula worked out one part at a time, each step
 * showing the formula with the parts done so far replaced by their
 * values and the part to work out next underlined.
 */
export interface EvaluationStep {
  /** The formula as it stands at this step, without its `=`. */
  text: string;
  /** Where the part worked out next is, in `text`; undefined on the last step, the result. */
  underline?: { start: number; end: number };
  /** The cell the underlined reference points at, when it holds a formula to Step In to. */
  stepIn?: CellAddress;
}

/** Functions whose arguments are references, not values: their cells aren't shown as values first. */
const TAKES_REFERENCES = new Set([
  'ROW',
  'ROWS',
  'COLUMN',
  'COLUMNS',
  'AREAS',
  'OFFSET',
  'INDEX',
  'CELL',
  'ISREF',
  'ISFORMULA',
  'FORMULATEXT',
  'SHEET',
  'SHEETS',
  'SUBTOTAL',
  'AGGREGATE',
  'SUMIF',
  'SUMIFS',
  'COUNTIF',
  'COUNTIFS',
  'AVERAGEIF',
  'AVERAGEIFS',
  'MAXIFS',
  'MINIFS',
  'COUNTBLANK',
]);

/** Functions whose arguments only mean something together, so the call is one step. */
const WHOLE_CALLS = new Set([
  'LET',
  'LAMBDA',
  'MAP',
  'REDUCE',
  'SCAN',
  'BYROW',
  'BYCOL',
  'MAKEARRAY',
  'ISOMITTED',
]);

/** Whether a node is worked out as a step of its own. */
function isStep(node: Node, parent: Node | undefined, value: () => Value): boolean {
  switch (node.type) {
    case 'call':
    case 'invoke':
    case 'percent':
      return true;
    case 'unary':
      return !(node.op === '-' && node.operand.type === 'number');
    case 'binary':
      if (node.op === ':' || node.op === ' ' || node.op === ',')
        return referenceStep(parent, value);
      return true;
    case 'ref':
    case 'name':
    case 'spill':
      return referenceStep(parent, value);
    default:
      return false;
  }
}

/**
 * A reference is shown as its value first when an operator reads it, or
 * a function reads one cell's value; a range a function reads is left
 * for the function, as Excel's SUM(A1:A3) is one step.
 */
function referenceStep(parent: Node | undefined, value: () => Value): boolean {
  if (parent?.type === 'call') {
    if (TAKES_REFERENCES.has(parent.name)) return false;
    const result = value();
    return !(result instanceof RefValue) || result.isCell;
  }
  return parent?.type !== 'binary' || ![':', ' ', ','].includes(parent.op);
}

/** The order in which the parts of a formula are worked out, innermost and leftmost first. */
function stepOrder(root: Node, evaluate: (node: Node) => Value): Node[] {
  const order: Node[] = [];
  const visit = (node: Node, parent: Node | undefined) => {
    const children = childrenOf(node);
    if (node.type === 'call' && WHOLE_CALLS.has(node.name)) {
      order.push(node);
      return;
    }
    if (node.type === 'call' && (node.name === 'IF' || node.name === 'IFERROR')) {
      // Only the branch taken is worked out.
      const [first, ...rest] = node.args;
      if (first) visit(first, node);
      const result = first ? evaluate(first) : null;
      const taken =
        node.name === 'IF'
          ? rest[truthy(result) ? 0 : 1]
          : isCellError(scalarOf(result))
            ? rest[0]
            : undefined;
      if (taken) visit(taken, node);
    } else for (const child of children) visit(child, node);
    if (isStep(node, parent, () => evaluate(node))) order.push(node);
  };
  visit(root, undefined);
  if (order[order.length - 1] !== root) order.push(root);
  return order;
}

function scalarOf(value: Value): Value {
  if (
    value instanceof RefValue ||
    (value !== null && typeof value === 'object' && !isCellError(value))
  )
    return null;
  return value;
}

function truthy(value: Value): boolean {
  const scalar = scalarOf(value);
  if (typeof scalar === 'number') return scalar !== 0;
  if (typeof scalar === 'boolean') return scalar;
  return false;
}

function childrenOf(node: Node): Node[] {
  switch (node.type) {
    case 'call':
      return node.args;
    case 'invoke':
      return [node.callee, ...node.args];
    case 'unary':
    case 'percent':
      return [node.operand];
    case 'binary':
      return [node.left, node.right];
    case 'paren':
      return [node.inner];
    default:
      return [];
  }
}

/**
 * Prints `node` with the parts in `done` as their values, noting where
 * `target` lands. Parentheses around a part done go with it.
 */
function show(
  node: Node,
  done: ReadonlyMap<Node, string>,
  target: Node | undefined,
): { text: string; start: number; end: number } {
  let start = -1;
  let end = -1;
  const print = (part: Node, offset: number): string => {
    const known = done.get(part) ?? (part.type === 'paren' ? done.get(part.inner) : undefined);
    let text: string;
    if (known !== undefined) text = known;
    else
      switch (part.type) {
        case 'call': {
          let out = `${part.name}(`;
          part.args.forEach((arg, i) => {
            if (i > 0) out += ',';
            out += print(arg, offset + out.length);
          });
          text = `${out})`;
          break;
        }
        case 'invoke': {
          let out = print(part.callee, offset);
          out += '(';
          part.args.forEach((arg, i) => {
            if (i > 0) out += ',';
            out += print(arg, offset + out.length);
          });
          text = `${out})`;
          break;
        }
        case 'unary':
          text = part.op + print(part.operand, offset + part.op.length);
          break;
        case 'percent':
          text = `${print(part.operand, offset)}%`;
          break;
        case 'binary': {
          const left = print(part.left, offset);
          text = left + part.op + print(part.right, offset + left.length + part.op.length);
          break;
        }
        case 'paren':
          text = `(${print(part.inner, offset + 1)})`;
          break;
        default:
          text = printFormula(part);
      }
    if (part === target) {
      start = offset;
      end = offset + text.length;
    }
    return text;
  };
  const text = print(node, 0);
  return { text, start, end };
}

/**
 * Evaluate Formula's steps for `formula` (with or without `=`) in cell
 * `at`, from the values as they stand: the first underlines the first
 * part to work out, the last is the result. A formula Excel couldn't read
 * is one step, as typed.
 */
export function evaluateSteps(engine: Engine, formula: string, at: CellAddress): EvaluationStep[] {
  const body = formula.startsWith('=') ? formula.slice(1) : formula;
  const parsed = parseFormula(body);
  if (!parsed.ok) return [{ text: body }];
  const values = new Map<Node, Value>();
  const evaluate = (node: Node): Value => {
    let value = values.get(node);
    if (value === undefined && !values.has(node)) {
      value = engine.evaluateNode(node, at.sheetId, at.row, at.col);
      values.set(node, value);
    }
    return value ?? null;
  };
  const order = stepOrder(parsed.ast, evaluate);
  const done = new Map<Node, string>();
  const steps: EvaluationStep[] = [];
  for (const node of order) {
    const { text, start, end } = show(parsed.ast, done, node);
    const step: EvaluationStep = { text, underline: { start, end } };
    const value = evaluate(node);
    if (node.type === 'ref' && value instanceof RefValue && value.isCell) {
      const area = value.areas[0];
      if (area && engine.getFormula(area.sheetId, area.top, area.left) !== undefined)
        step.stepIn = { sheetId: area.sheetId, row: area.top, col: area.left };
    }
    steps.push(step);
    done.set(node, valueText(engine, value));
  }
  steps.push({ text: show(parsed.ast, done, undefined).text });
  return steps;
}
