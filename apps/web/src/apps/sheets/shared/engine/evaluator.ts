import { boundingRange, intersect } from '../model/address';
import { cellError, isCellError, type CellError } from '../model/values';

import type { BinaryNode, BinaryOp, Node, RefNode, TableNode } from './ast';
import {
  ArrayValue,
  broadcastAt,
  broadcastShape,
  isScalar,
  LambdaValue,
  MAX_ARRAY_CELLS,
  RefValue,
  type Area,
  type Lazy,
  type Matrix,
  type Scalar,
  type Value,
} from './calcValues';
import { checkNumber, checkText, compareValues, toNumber, toText } from './coerce';
import {
  argKind,
  getFunction,
  type Arg,
  type CallContext,
  type CellLook,
  type PivotDataRequest,
  type RowHidden,
} from './functions/registry';
import { parseTableSpec, resolveTableSpec, type TableInfo } from './structured';

/**
 * Calculates a formula's syntax tree. The evaluator knows Excel's
 * operators, coercion and array rules; everything about the workbook
 * (cells, sheets, names, spills) comes from an EvalHost, which the engine
 * provides. Reading a cell may throw (the engine's way of asking for
 * another cell to be calculated first); the evaluator lets it through.
 */
export interface EvalHost {
  readonly date1904: boolean;
  /** The id of the sheet called `name` (any case), or undefined. */
  sheetId(name: string): number | undefined;
  /** A PivotTable value, for GETPIVOTDATA; undefined is #REF!. */
  pivotData?(request: PivotDataRequest): Scalar | undefined;
  /** The ids of the sheets from `first` to `last` in tab order, for 3D references. */
  sheetSpan(first: string, last: string): number[] | undefined;
  cellValue(sheetId: number, row: number, col: number): Scalar;
  /** Visits stored non-empty values inside an area; false from `visit` stops. */
  forEachValue(
    area: Area,
    visit: (value: Exclude<Scalar, null>, row: number, col: number) => unknown,
  ): void;
  /**
   * The area a formula's array spilled into, for `A1#`: an error when the
   * spill is blocked, undefined when the cell holds no array formula.
   */
  spillArea(sheetId: number, row: number, col: number): Area | CellError | undefined;
  /** The parsed formula of a defined name visible from `sheetId`, or undefined. */
  definedName(name: string, sheetId: number): Node | undefined;
  /** The parsed formula a cell holds, or undefined for a constant (hosts may leave this out). */
  cellFormula?(sheetId: number, row: number, col: number): Node | undefined;
  /**
   * Whether a row is hidden, for SUBTOTAL and AGGREGATE: 'filtered' when a
   * filter hides it, 'hidden' when hidden by hand, undefined when shown
   * (hosts may leave this out: every row then counts as shown).
   */
  rowHidden?(sheetId: number, row: number): RowHidden;
  now(): number;
  random(): number;
  /** A cell's formula without its `=`; undefined for a constant. Optional, as are the rest. */
  formula?(sheetId: number, row: number, col: number): string | undefined;
  /** The sheet ids in tab order. */
  sheetIds?(): readonly number[];
  sheetName?(sheetId: number): string | undefined;
  /** A cell's number format, alignment and protection, and its column's width, for CELL. */
  cellLook?(sheetId: number, row: number, col: number): CellLook | undefined;
  /**
   * The table called `name` (any case), or with no name the one holding
   * the cell at `row`, `col` of `sheetId`, for structured references.
   */
  table?(
    name: string | undefined,
    sheetId: number,
    row: number,
    col: number,
  ): TableInfo | undefined;
}

/** Where a formula is being calculated, and the LET names and LAMBDA parameters in force. */
export interface Frame {
  sheetId: number;
  row: number;
  col: number;
  names: ReadonlyMap<string, Value> | undefined;
  /** The parameters of the LAMBDA being calculated that its call left out (ISOMITTED). */
  omitted?: ReadonlySet<string> | undefined;
}

/**
 * How deep LAMBDAs may call each other before the result is #NUM!, as
 * Excel stops runaway recursion. Running out of stack sooner is #NUM! too.
 */
const MAX_LAMBDA_DEPTH = 1000;

/** CELL's view of a cell when the host doesn't describe it: Normal, in a default-width column. */
const DEFAULT_LOOK: CellLook = {
  numFmt: 'General',
  hAlign: 'general',
  locked: true,
  width: 8.43,
  defaultWidth: true,
};

const VALUE = cellError('#VALUE!');
const REF = cellError('#REF!');
const NAME = cellError('#NAME?');
const NULL = cellError('#NULL!');
const DIV0 = cellError('#DIV/0!');
const NUM = cellError('#NUM!');
const CALC = cellError('#CALC!');

/** A reference's cells as a matrix, read on demand. */
class AreaMatrix implements Matrix {
  readonly rows: number;
  readonly cols: number;

  constructor(
    private readonly host: EvalHost,
    private readonly area: Area,
  ) {
    this.rows = area.bottom - area.top + 1;
    this.cols = area.right - area.left + 1;
  }

  get(row: number, col: number): Scalar {
    return this.host.cellValue(this.area.sheetId, this.area.top + row, this.area.left + col);
  }
}

class LazyArg implements Lazy {
  constructor(
    readonly node: Node,
    private readonly evaluator: Evaluator,
    private readonly frame: Frame,
  ) {}

  value(): Value {
    return this.evaluator.eval(this.node, this.frame);
  }
}

/** The number Excel shows for a sum that is zero but for floating-point noise, as 0.3-0.2-0.1. */
function snapToZero(result: number, a: number, b: number): number {
  return result !== 0 && Math.abs(result) < Math.max(Math.abs(a), Math.abs(b)) * 2 ** -49
    ? 0
    : result;
}

function arithmetic(op: BinaryOp, a: number, b: number, snap: boolean): number | CellError {
  switch (op) {
    case '+':
      return checkNumber(snap ? snapToZero(a + b, a, b) : a + b);
    case '-':
      return checkNumber(snap ? snapToZero(a - b, a, b) : a - b);
    case '*':
      return checkNumber(a * b);
    case '/':
      return b === 0 ? DIV0 : checkNumber(a / b);
    default:
      if (a === 0 && b === 0) return NUM;
      if (a === 0 && b < 0) return DIV0;
      return checkNumber(a ** b);
  }
}

/** A binary operator on two single values. */
export function scalarOp(op: BinaryOp, a: Scalar, b: Scalar, snap = false): Scalar {
  if (isCellError(a)) return a;
  if (isCellError(b)) return b;
  switch (op) {
    case '&': {
      const left = toText(a);
      const right = toText(b);
      if (isCellError(left)) return left;
      if (isCellError(right)) return right;
      return checkText(left + right);
    }
    case '=':
      return compareValues(a, b) === 0;
    case '<>':
      return compareValues(a, b) !== 0;
    case '<':
      return compareValues(a, b) < 0;
    case '>':
      return compareValues(a, b) > 0;
    case '<=':
      return compareValues(a, b) <= 0;
    case '>=':
      return compareValues(a, b) >= 0;
    default: {
      const left = toNumber(a);
      if (isCellError(left)) return left;
      const right = toNumber(b);
      if (isCellError(right)) return right;
      return arithmetic(op, left, right, snap);
    }
  }
}

/** Applies `fn` to each position of the broadcast shape of `matrices`. */
function lift(matrices: readonly Matrix[], fn: (row: number, col: number) => Scalar): Value {
  const { rows, cols } = broadcastShape(matrices);
  if (rows * cols > MAX_ARRAY_CELLS) return NUM;
  return ArrayValue.build(rows, cols, fn);
}

/** Evaluates syntax trees against an EvalHost; see EvalHost. */
export class Evaluator {
  private readonly namesInUse = new Set<string>();
  /** How many LAMBDA calls are being calculated, one inside another. */
  private lambdaDepth = 0;

  constructor(readonly host: EvalHost) {}

  /**
   * A formula's result as a cell holds it: a single value, or an array to
   * spill. A reference gives its values, blanks as 0; an empty result is 0.
   */
  evaluateFormula(ast: Node, sheetId: number, row: number, col: number): Scalar | ArrayValue {
    return this.toResult(this.evaluateTop(ast, sheetId, row, col));
  }

  /**
   * A formula's result before it goes in a cell: a reference stays one, for
   * callers that read its cells as they are (a validation list's source).
   */
  evaluateTop(ast: Node, sheetId: number, row: number, col: number): Value {
    const frame: Frame = { sheetId, row, col, names: undefined };
    return ast.type === 'binary' && (ast.op === '+' || ast.op === '-')
      ? this.binary(ast, frame, true)
      : this.eval(ast, frame);
  }

  /** A value as a cell holds it; see evaluateFormula. */
  toResult(value: Value): Scalar | ArrayValue {
    let matrix: Matrix;
    if (value instanceof RefValue) {
      const area = value.area;
      if (!area) return VALUE;
      if (area.top === area.bottom && area.left === area.right)
        return this.host.cellValue(area.sheetId, area.top, area.left) ?? 0;
      matrix = new AreaMatrix(this.host, area);
      if (matrix.rows * matrix.cols > MAX_ARRAY_CELLS) return NUM;
    } else if (value instanceof ArrayValue) matrix = value;
    else return value ?? 0;
    if (matrix.rows === 0 || matrix.cols === 0) return CALC;
    if (matrix.rows === 1 && matrix.cols === 1) return matrix.get(0, 0) ?? 0;
    return ArrayValue.build(matrix.rows, matrix.cols, (r, c) => matrix.get(r, c) ?? 0);
  }

  /** Evaluates a node to a value, reference or array. */
  eval(node: Node, frame: Frame): Value {
    switch (node.type) {
      case 'number':
      case 'string':
      case 'bool':
        return node.value;
      case 'error':
        return cellError(node.code);
      case 'missing':
        return null;
      case 'ref':
        return this.ref(node, frame);
      case 'spill': {
        const ref = this.ref(node.ref, frame);
        const anchor = ref instanceof RefValue && ref.isCell ? ref.area : undefined;
        if (!anchor) return isCellError(ref) ? ref : REF;
        const area = this.host.spillArea(anchor.sheetId, anchor.top, anchor.left);
        if (isCellError(area)) return area;
        return area ? new RefValue([area]) : REF;
      }
      case 'name':
        return this.name(node.name, node.sheet, frame);
      case 'call':
        return this.call(node.name, node.args, frame);
      case 'invoke': {
        const callee = this.eval(node.callee, frame);
        if (callee instanceof LambdaValue) return this.invoke(callee, node.args, frame);
        return isCellError(callee) ? callee : VALUE;
      }
      case 'paren':
        return this.eval(node.inner, frame);
      case 'array':
        return ArrayValue.fromRows(node.rows);
      case 'unary':
        return this.unary(node.op, node.operand, frame);
      case 'percent':
        return this.mapValue(this.eval(node.operand, frame), (value) => {
          const n = toNumber(value);
          return isCellError(n) ? n : n / 100;
        });
      case 'binary':
        return this.binary(node, frame, false);
      case 'table':
        return this.table(node, frame);
    }
  }

  /** A structured reference: #REF! when its table, or what it asks of it, isn't there. */
  private table(node: TableNode, frame: Frame): Value {
    const { sheetId, row, col } = frame;
    const table = this.host.table?.(node.table || undefined, sheetId, row, col);
    const spec = parseTableSpec(node.spec);
    if (!table || !spec) return REF;
    const area = resolveTableSpec(table, spec, row);
    return isCellError(area) ? area : new RefValue([area]);
  }

  private ref(node: RefNode, frame: Frame): Value {
    const { top, left, bottom, right } = node.ref;
    if (node.sheetEnd !== undefined && node.sheet !== undefined) {
      const ids = this.host.sheetSpan(node.sheet, node.sheetEnd);
      if (!ids) return REF;
      return new RefValue(ids.map((sheetId) => ({ sheetId, top, left, bottom, right })));
    }
    const sheetId = node.sheet === undefined ? frame.sheetId : this.host.sheetId(node.sheet);
    if (sheetId === undefined) return REF;
    return new RefValue([{ sheetId, top, left, bottom, right }]);
  }

  private name(name: string, sheet: string | undefined, frame: Frame): Value {
    const key = name.toUpperCase();
    if (sheet === undefined) {
      const local = frame.names?.get(key);
      if (local !== undefined) return local;
    }
    const sheetId = sheet === undefined ? frame.sheetId : this.host.sheetId(sheet);
    if (sheetId === undefined) return REF;
    const ast = this.host.definedName(name, sheetId);
    if (!ast && sheet === undefined) {
      // A table's name on its own is its data rows, as Table1[].
      const table = this.host.table?.(name, sheetId, frame.row, frame.col);
      if (table) return this.table({ type: 'table', table: table.name, spec: '[]' }, frame);
    }
    // A name defined in terms of itself has no value.
    if (!ast || this.namesInUse.has(key)) return NAME;
    this.namesInUse.add(key);
    try {
      return this.eval(ast, { ...frame, names: undefined, omitted: undefined });
    } finally {
      this.namesInUse.delete(key);
    }
  }

  private unary(op: '-' | '+' | '@', operand: Node, frame: Frame): Value {
    const value = this.eval(operand, frame);
    if (op === '+') return value;
    if (op === '@') return this.intersectImplicit(value, frame);
    return this.mapValue(value, (v) => {
      const n = toNumber(v);
      return isCellError(n) ? n : n === 0 ? 0 : -n;
    });
  }

  /** `@x`: the one value of x in line with the formula's cell, as pre-array Excel did. */
  intersectImplicit(value: Value, frame: Frame): Scalar {
    if (value instanceof ArrayValue) return value.rows > 0 ? value.get(0, 0) : VALUE;
    if (!(value instanceof RefValue)) return value;
    const area = value.area;
    if (!area) return VALUE;
    const { sheetId, top, left, bottom, right } = area;
    if (top === bottom && left === right) return this.host.cellValue(sheetId, top, left);
    if (left === right && frame.row >= top && frame.row <= bottom)
      return this.host.cellValue(sheetId, frame.row, left);
    if (top === bottom && frame.col >= left && frame.col <= right)
      return this.host.cellValue(sheetId, top, frame.col);
    return VALUE;
  }

  /** A value as a scalar or matrix, as operators read it. */
  private operand(value: Value): Scalar | Matrix {
    if (value instanceof ArrayValue) return value;
    if (!(value instanceof RefValue)) return value;
    const area = value.area;
    if (!area) return VALUE;
    if (area.top === area.bottom && area.left === area.right)
      return this.host.cellValue(area.sheetId, area.top, area.left);
    return new AreaMatrix(this.host, area);
  }

  /** Applies a scalar function to a value, elementwise over arrays and ranges. */
  private mapValue(value: Value, fn: (value: Scalar) => Scalar): Value {
    const operand = this.operand(value);
    if (!isMatrix(operand)) return fn(operand);
    return lift([operand], (r, c) => fn(operand.get(r, c)));
  }

  private binary(node: BinaryNode, frame: Frame, snap: boolean): Value {
    const { op } = node;
    if (op === ':' || op === ' ' || op === ',') return this.refOp(node, frame);
    const left = this.operand(this.eval(node.left, frame));
    const right = this.operand(this.eval(node.right, frame));
    if (!isMatrix(left) && !isMatrix(right)) return scalarOp(op, left, right, snap);
    const matrices = [left, right].filter(isMatrix);
    return lift(matrices, (r, c) =>
      scalarOp(
        op,
        isMatrix(left) ? broadcastAt(left, r, c) : left,
        isMatrix(right) ? broadcastAt(right, r, c) : right,
        snap,
      ),
    );
  }

  /** The reference operators: range `:`, intersection ` ` and union `,`. */
  private refOp(node: BinaryNode, frame: Frame): Value {
    const left = this.eval(node.left, frame);
    if (isCellError(left)) return left;
    const right = this.eval(node.right, frame);
    if (isCellError(right)) return right;
    if (!(left instanceof RefValue) || !(right instanceof RefValue)) return VALUE;
    if (node.op === ',') return new RefValue([...left.areas, ...right.areas]);
    if (node.op === ':') {
      const areas = [...left.areas, ...right.areas];
      let bounds: Area | undefined;
      for (const area of areas) {
        if (bounds && area.sheetId !== bounds.sheetId) return VALUE;
        bounds = bounds ? { ...boundingRange(bounds, area), sheetId: bounds.sheetId } : area;
      }
      return bounds ? new RefValue([bounds]) : VALUE;
    }
    const areas: Area[] = [];
    for (const a of left.areas)
      for (const b of right.areas) {
        if (a.sheetId !== b.sheetId) continue;
        const overlap = intersect(a, b);
        if (overlap) areas.push({ ...overlap, sheetId: a.sheetId });
      }
    return areas.length ? new RefValue(areas) : NULL;
  }

  private call(name: string, argNodes: readonly Node[], frame: Frame): Value {
    const def = getFunction(name);
    if (!def) {
      // A LAMBDA named by LET, a parameter or a defined name; #NAME? when there is none.
      const named = this.name(name, undefined, frame);
      if (named instanceof LambdaValue) return this.invoke(named, argNodes, frame);
      return isCellError(named) ? named : VALUE;
    }
    if (argNodes.length < def.minArgs || argNodes.length > def.maxArgs) return VALUE;
    const ctx = this.context(frame);
    const args: Arg[] = [];
    // Positions of arguments to call the function over elementwise.
    let lifted: { index: number; matrix: Matrix }[] | undefined;
    for (let i = 0; i < argNodes.length; i++) {
      const node = argNodes[i] ?? { type: 'missing' };
      const kind = argKind(def, i);
      if (kind === 'lazy') {
        args.push(new LazyArg(node, this, frame));
        continue;
      }
      const value = this.eval(node, frame);
      if (kind === 'any') args.push(value);
      else if (kind === 'ref') {
        if (!(value instanceof RefValue)) return isCellError(value) ? value : VALUE;
        args.push(value);
      } else {
        const operand = this.operand(value);
        if (isMatrix(operand)) {
          (lifted ??= []).push({ index: i, matrix: operand });
          args.push(null);
        } else {
          if (kind === 'value' && isCellError(operand)) return operand;
          args.push(operand);
        }
      }
    }
    if (!lifted) return def.call(args, ctx);
    const parts = lifted;
    return lift(
      parts.map((part) => part.matrix),
      (r, c) => {
        const elementArgs = args.slice();
        for (const { index, matrix } of parts) {
          const element = broadcastAt(matrix, r, c);
          if (argKind(def, index) === 'value' && isCellError(element)) return element;
          elementArgs[index] = element;
        }
        return this.toScalar(def.call(elementArgs, ctx), frame);
      },
    );
  }

  /** Calls a LAMBDA with arguments written in the formula; an empty one is left out. */
  private invoke(lambda: LambdaValue, argNodes: readonly Node[], frame: Frame): Value {
    if (argNodes.length !== lambda.params.length) return VALUE;
    const args = argNodes.map((node) =>
      node.type === 'missing' ? undefined : this.eval(node, frame),
    );
    return this.callLambda(lambda, args, frame);
  }

  /**
   * Calculates a LAMBDA's body with its parameters bound to `args`
   * (undefined for one left out, which ISOMITTED sees), on top of the names
   * in force where the LAMBDA was written. Arguments arrive as evaluated,
   * errors and references included. The wrong number of them is #VALUE!.
   */
  callLambda(lambda: LambdaValue, args: readonly (Value | undefined)[], frame: Frame): Value {
    if (args.length !== lambda.params.length) return VALUE;
    if (this.lambdaDepth >= MAX_LAMBDA_DEPTH) return NUM;
    const names = new Map(lambda.closure);
    const omitted = new Set<string>();
    lambda.params.forEach((param, i) => {
      const arg = args[i];
      if (arg === undefined) omitted.add(param);
      names.set(param, arg ?? null);
    });
    this.lambdaDepth++;
    try {
      return this.eval(lambda.body, { ...frame, names, omitted });
    } catch (error) {
      if (error instanceof RangeError) return NUM;
      throw error;
    } finally {
      this.lambdaDepth--;
    }
  }

  /** A function's result reduced to one value, for one element of a lifted call. */
  private toScalar(value: Value, frame: Frame): Scalar {
    if (isScalar(value)) return value;
    if (value instanceof ArrayValue) return value.rows > 0 ? value.get(0, 0) : CALC;
    return this.intersectImplicit(value, frame);
  }

  private context(frame: Frame): CallContext {
    const { host } = this;
    return {
      sheetId: frame.sheetId,
      row: frame.row,
      col: frame.col,
      date1904: host.date1904,
      names: frame.names,
      omitted: frame.omitted,
      callLambda: (lambda, args) => this.callLambda(lambda, args, frame),
      formula: (sheetId, row, col) => {
        const formula = host.formula?.(sheetId, row, col);
        return formula === undefined ? undefined : `=${formula}`;
      },
      sheetIds: () => host.sheetIds?.() ?? [frame.sheetId],
      sheetName: (sheetId) => host.sheetName?.(sheetId),
      sheetNamed: (name) => host.sheetId(name),
      cellLook: (sheetId, row, col) => host.cellLook?.(sheetId, row, col) ?? DEFAULT_LOOK,
      pivotData: (request) => host.pivotData?.(request),
      now: () => host.now(),
      random: () => host.random(),
      cellValue: (sheetId, row, col) => host.cellValue(sheetId, row, col),
      cellFormula: (sheetId, row, col) => host.cellFormula?.(sheetId, row, col),
      rowHidden: (sheetId, row) => host.rowHidden?.(sheetId, row),
      forEachValue: (ref, visit) => {
        const state = { stopped: false };
        for (const area of ref.areas) {
          host.forEachValue(area, (value, row, col) => {
            if (visit(value, row, col, area.sheetId) !== false) return true;
            state.stopped = true;
            return false;
          });
          if (state.stopped) return;
        }
      },
      matrix: (value) => {
        if (value instanceof ArrayValue) return value;
        if (value instanceof RefValue) {
          const area = value.area;
          return area ? new AreaMatrix(host, area) : VALUE;
        }
        return new ArrayValue(1, 1, [value]);
      },
      evaluate: (node, names) => this.eval(node, names ? { ...frame, names } : frame),
    };
  }
}

function isMatrix(value: Scalar | Matrix): value is Matrix {
  return value !== null && typeof value === 'object' && 'rows' in value;
}
