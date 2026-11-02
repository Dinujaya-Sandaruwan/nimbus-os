import type { HorizontalAlign } from '../../model/styles';
import type { CellError } from '../../model/values';
import type { Node } from '../ast';
import type { LambdaValue, Lazy, Matrix, RefValue, Scalar, Value } from '../calcValues';

/**
 * The worksheet functions the formula engine knows.
 *
 * ## Adding a function
 *
 * Functions live in this folder, one file per Excel category (math.ts,
 * logical.ts, text.ts, lookup.ts, statistical.ts, dateTime.ts, ...). Each
 * file calls `registerFunctions([...])` with its definitions, and index.ts
 * imports every file once. To add one:
 *
 * 1. Pick the category file (or add one and import it from index.ts).
 * 2. Add a `FunctionDef`:
 *
 *    ```ts
 *    {
 *      name: 'ROUND',          // upper case, without `_xlfn.`
 *      minArgs: 2,
 *      maxArgs: 2,
 *      args: ['value', 'value'],
 *      call: ([number, digits]) => ...,
 *    }
 *    ```
 *
 *    - `minArgs`/`maxArgs`: how many arguments it takes (Excel's limit is
 *      255). A call outside the range calculates as #VALUE!.
 *    - `args`: how each argument arrives (see `ArgKind`). When there are
 *      more arguments than kinds, the last `repeat` kinds (default 1)
 *      repeat, so SUM is `['any']` and SUMIFS is
 *      `['ref', 'ref', 'value']` with `repeat: 2`.
 *    - `volatile: true` for functions whose result can change without any
 *      cell changing (NOW, RAND, OFFSET): their cells recalculate every
 *      time anything does.
 *    - `call(args, ctx)`: the arguments, in order, as their kinds promise
 *      (cast them: `args as Scalar[]` when every kind is 'value'). Return a
 *      number, string, boolean, `cellError(...)`, null (blank, shown as 0),
 *      an `ArrayValue` (which spills) or a `RefValue` (for functions like
 *      INDEX that return references). Never throw for bad input; return
 *      the error Excel gives. Exceptions from `ctx` reads must propagate:
 *      the engine uses them to calculate cells in order.
 * 3. Use the helpers: args.ts flattens numbers the way SUM does and
 *    coerces single values; criteria.ts matches *IF(S) criteria; ../coerce.ts
 *    has Excel's conversions and comparison.
 * 4. Test it in a `<category>.test.ts` beside it, against what Excel gives.
 */

/**
 * How an argument reaches `call`:
 *
 * - `value`: a single value. Given a range or array, the function is called
 *   once per element and the results form an array (`=ABS(A1:A3)` spills
 *   three values). An error argument is the result without calling.
 * - `valueOrError`: as `value`, but errors are passed in (IFERROR, ISERROR).
 * - `any`: the value as evaluated, unconverted: a scalar, `RefValue` or
 *   `ArrayValue` (SUM, INDEX, COUNTA).
 * - `ref`: a `RefValue`; anything else makes the result #VALUE! (ROW, the
 *   ranges of SUMIF).
 * - `lazy`: a `Lazy`, evaluated only when the function asks (IF, IFERROR's
 *   fallback, CHOOSE, LET).
 */
export type ArgKind = 'value' | 'valueOrError' | 'any' | 'ref' | 'lazy';

/** An argument as `call` receives it. */
export type Arg = Value | Lazy;

/** How a row is hidden, if it is (see `CallContext.rowHidden`). */
export type RowHidden = 'filtered' | 'hidden' | undefined;

/** What a function can ask of the cell calling it. */
export interface CallContext {
  /** Where the formula is. */
  readonly sheetId: number;
  readonly row: number;
  readonly col: number;
  /** Whether date serials count from 1904. */
  readonly date1904: boolean;
  /** The time the calculation started, in milliseconds since 1970 (shared by every NOW). */
  now(): number;
  /** A random number in [0, 1). */
  random(): number;
  /** One cell's value; null when empty. */
  cellValue(sheetId: number, row: number, col: number): Scalar;
  /**
   * The parsed formula a cell holds, undefined for a constant: for the
   * database functions' computed criteria, which re-run a criteria cell's
   * formula against each record.
   */
  cellFormula(sheetId: number, row: number, col: number): Node | undefined;
  /**
   * Whether a row is hidden: 'filtered' when a filter hides it, 'hidden'
   * when hidden by hand, undefined when shown. SUBTOTAL's 1-11 skip
   * filtered rows; SUBTOTAL's 101-111 and AGGREGATE's options 1, 3, 5 and
   * 7 skip both.
   */
  rowHidden(sheetId: number, row: number): RowHidden;
  /**
   * Visits the non-empty cells of a reference, row by row within each
   * area. Empty cells are skipped, so whole columns cost only what they
   * hold. Return false from `visit` to stop.
   */
  forEachValue(
    ref: RefValue,
    visit: (value: Exclude<Scalar, null>, row: number, col: number, sheetId: number) => unknown,
  ): void;
  /** Any value as rows and columns; #VALUE! for a reference of several areas. */
  matrix(value: Value): Matrix | CellError;
  /** Evaluates a node where the function was called, with LET names added. */
  evaluate(node: Node, names?: ReadonlyMap<string, Value>): Value;
  /** The LET names and LAMBDA parameters in force where the function was called, keyed in upper case. */
  readonly names: ReadonlyMap<string, Value> | undefined;
  /** The parameters, upper case, that the call of the LAMBDA being calculated left out. */
  readonly omitted: ReadonlySet<string> | undefined;
  /**
   * Calls a LAMBDA (MAP, REDUCE, ...): its body calculated with the
   * parameters bound to `args`, undefined for one left out. The wrong
   * number of arguments is #VALUE!; runaway recursion #NUM!.
   */
  callLambda(lambda: LambdaValue, args: readonly (Value | undefined)[]): Value;
  /** A cell's formula with its `=`, or undefined for a constant or empty cell (FORMULATEXT). */
  formula(sheetId: number, row: number, col: number): string | undefined;
  /** The workbook's sheet ids in tab order, hidden sheets included (SHEET, SHEETS). */
  sheetIds(): readonly number[];
  /** A sheet's name, or undefined. */
  sheetName(sheetId: number): string | undefined;
  /** The id of the sheet called `name` (any case), or undefined. */
  sheetNamed(name: string): number | undefined;
  /** How a cell looks, for CELL: Normal and the default width when the host doesn't say. */
  cellLook(sheetId: number, row: number, col: number): CellLook;
  /**
   * GETPIVOTDATA: a value of the PivotTable at a cell, undefined when there
   * is no such table or value (hosts may leave this out: every call is then #REF!).
   */
  pivotData?(request: PivotDataRequest): Scalar | undefined;
}

/** What GETPIVOTDATA asks for: a value field, a cell of the PivotTable, and field and item pairs. */
export interface PivotDataRequest {
  /** The value field's name, as "Sum of Sales" or the source field "Sales". */
  dataField: string;
  sheetId: number;
  row: number;
  col: number;
  pairs: { field: string; item: Scalar }[];
}

/** What CELL reports of a cell's formatting and its column. */
export interface CellLook {
  /** Number format code, as `#,##0.00` or `General`. */
  numFmt: string;
  hAlign: HorizontalAlign;
  locked: boolean;
  /** The column's width in characters, and whether it is the sheet's default. */
  width: number;
  defaultWidth: boolean;
}

/** A worksheet function; see the top of this file. */
export interface FunctionDef {
  name: string;
  minArgs: number;
  maxArgs: number;
  args: readonly ArgKind[];
  /** How many of the last `args` repeat for extra arguments; 1 when absent. */
  repeat?: number;
  volatile?: boolean;
  call(args: readonly Arg[], ctx: CallContext): Value;
}

const functions = new Map<string, FunctionDef>();

/** Adds functions, replacing any with the same name. */
export function registerFunctions(defs: readonly FunctionDef[]): void {
  for (const def of defs) functions.set(def.name.toUpperCase(), def);
}

/** The function called `name` (any case), or undefined: such a call is #NAME?. */
export function getFunction(name: string): FunctionDef | undefined {
  return functions.get(name.toUpperCase());
}

/** Every registered function's name, sorted, as Insert Function lists them. */
export function functionNames(): string[] {
  return [...functions.keys()].sort();
}

/** The kind of argument `index` of `def`. */
export function argKind(def: FunctionDef, index: number): ArgKind {
  const { args } = def;
  if (index < args.length) return args[index] ?? 'any';
  const repeat = Math.min(def.repeat ?? 1, args.length);
  const start = args.length - repeat;
  return args[start + ((index - args.length) % repeat)] ?? 'any';
}
