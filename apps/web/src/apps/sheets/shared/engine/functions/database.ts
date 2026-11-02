import { cellError, isCellError, parseError, type CellError } from '../../model/values';
import type { Node } from '../ast';
import { ArrayValue, RefValue, type Matrix, type Scalar, type Value } from '../calcValues';
import { textToNumber, toText } from '../coerce';
import { translateTree } from '../translate';

import { parseCriteria, type Criteria } from './criteria';
import { searchMatrix } from './lookupMatch';
import { registerFunctions, type Arg, type CallContext } from './registry';

/**
 * The database functions (DSUM, DAVERAGE, DGET and the rest): a field of
 * the records in a list that meet a criteria range. Each criteria row is
 * one alternative (OR); the conditions across a row must all hold (AND).
 */

const VALUE = cellError('#VALUE!');
const NUM = cellError('#NUM!');
const DIV0 = cellError('#DIV/0!');

/** A test of one record, given its row in the database (1 is the first record). */
type RecordTest = (record: number) => boolean;

function labelOf(value: Scalar): string | undefined {
  if (value === null || isCellError(value)) return undefined;
  const text = toText(value);
  return isCellError(text) ? undefined : text.toLowerCase();
}

/** The database column a header label names, ignoring case; -1 when none does. */
function columnOf(database: Matrix, label: string | undefined): number {
  if (label === undefined || label === '') return -1;
  for (let c = 0; c < database.cols; c++) if (labelOf(database.get(0, c)) === label) return c;
  return -1;
}

/**
 * Criteria as typed into a criteria range: as COUNTIF reads them, except
 * that plain text matches values that begin with it, so `Tom` matches
 * `Tommy` but `=Tom` matches only `Tom`.
 */
function databaseCriteria(value: Scalar): Criteria {
  if (typeof value === 'string' && !/^[<>=]/.test(value)) {
    const upper = value.toUpperCase();
    const plain =
      textToNumber(value) === undefined &&
      upper !== 'TRUE' &&
      upper !== 'FALSE' &&
      parseError(value) === undefined;
    if (plain) return parseCriteria(`${value}*`);
  }
  return parseCriteria(value);
}

/**
 * A computed criterion: the formula in a criteria cell, written for the
 * first record, run again for each record as if copied down to its row.
 */
function computedTest(formula: Node, ctx: CallContext): RecordTest {
  return (record: number): boolean => {
    let value: Value = ctx.evaluate(translateTree(formula, record - 1, 0), new Map());
    if (value instanceof RefValue) {
      const area = value.area;
      value = area ? ctx.cellValue(area.sheetId, area.top, area.left) : VALUE;
    } else if (value instanceof ArrayValue) {
      value = value.get(0, 0);
    }
    return value === true || (typeof value === 'number' && value !== 0);
  };
}

/** The test each criteria row stands for; any of them may let a record through. */
function criteriaTests(
  database: Matrix,
  criteriaArg: Arg | undefined,
  ctx: CallContext,
): RecordTest[] | CellError {
  const criteriaValue = (criteriaArg ?? null) as Value;
  const criteria = searchMatrix(criteriaValue, ctx);
  if (isCellError(criteria)) return criteria;
  if (criteria.rows < 2) return VALUE;
  const area = criteriaValue instanceof RefValue ? criteriaValue.area : undefined;
  const columns = Array.from({ length: criteria.cols }, (_, c) =>
    columnOf(database, labelOf(criteria.get(0, c))),
  );
  const tests: RecordTest[] = [];
  for (let r = 1; r < Math.max(criteria.usedRows, 2); r++) {
    const conditions: RecordTest[] = [];
    for (let c = 0; c < criteria.usedCols; c++) {
      const column = columns[c] ?? -1;
      const formula =
        area && column < 0 ? ctx.cellFormula(area.sheetId, area.top + r, area.left + c) : undefined;
      const value = criteria.get(r, c);
      if (formula) conditions.push(computedTest(formula, ctx));
      else if (value === null) continue;
      else if (column < 0) conditions.push(() => false);
      else {
        const test = databaseCriteria(value);
        conditions.push((record) => test.test(database.get(record, column)));
      }
    }
    tests.push((record) => conditions.every((condition) => condition(record)));
  }
  // A blank criteria row sets no condition, so every record meets it.
  if (criteria.usedRows < criteria.rows) tests.push(() => true);
  return tests;
}

/**
 * The field argument as a database column: a label, or a number counting
 * from 1. -1 when left out, which only DCOUNT and DCOUNTA allow.
 */
function fieldOf(database: Matrix, field: Arg | undefined): number | CellError {
  if (field === undefined || field === null) return -1;
  const value = field as Scalar;
  if (isCellError(value)) return value;
  if (typeof value === 'number') {
    const index = Math.trunc(value);
    return index >= 1 && index <= database.cols ? index - 1 : VALUE;
  }
  if (typeof value !== 'string') return VALUE;
  const column = columnOf(database, value.toLowerCase());
  return column < 0 ? VALUE : column;
}

/**
 * The field's values in the records that meet the criteria, or (with the
 * field left out) 0 for each, so DCOUNT and DCOUNTA count every one.
 */
function selectedValues(
  args: readonly Arg[],
  ctx: CallContext,
  fieldOptional = false,
): Scalar[] | CellError {
  const [databaseArg, fieldArg, criteriaArg] = args;
  if (isCellError(databaseArg)) return databaseArg;
  if (isCellError(criteriaArg)) return criteriaArg;
  const database = searchMatrix((databaseArg ?? null) as Value, ctx);
  if (isCellError(database)) return database;
  const column = fieldOf(database, fieldArg);
  if (isCellError(column)) return column;
  if (column < 0 && !fieldOptional) return VALUE;
  const tests = criteriaTests(database, criteriaArg, ctx);
  if (isCellError(tests)) return tests;
  const values: Scalar[] = [];
  for (let record = 1; record < database.usedRows; record++) {
    if (tests.some((test) => test(record)))
      values.push(column < 0 ? 0 : database.get(record, column));
  }
  return values;
}

/** The numbers among the selected values; the first error among them instead, if any. */
function selectedNumbers(args: readonly Arg[], ctx: CallContext): number[] | CellError {
  const values = selectedValues(args, ctx);
  if (isCellError(values)) return values;
  const numbers: number[] = [];
  for (const value of values) {
    if (isCellError(value)) return value;
    if (typeof value === 'number') numbers.push(value);
  }
  return numbers;
}

/** Sum of squared deviations over n - 1 (sample) or n (population). */
function variance(numbers: readonly number[], sample: boolean): number | CellError {
  const n = numbers.length;
  if (n < (sample ? 2 : 1)) return DIV0;
  const mean = numbers.reduce((sum, x) => sum + x, 0) / n;
  const squares = numbers.reduce((sum, x) => sum + (x - mean) ** 2, 0);
  return squares / (sample ? n - 1 : n);
}

type Aggregate = (numbers: number[]) => number | CellError;

const aggregates: Record<string, Aggregate> = {
  DSUM: (numbers) => numbers.reduce((sum, x) => sum + x, 0),
  DAVERAGE: (numbers) =>
    numbers.length === 0 ? DIV0 : numbers.reduce((sum, x) => sum + x, 0) / numbers.length,
  DMAX: (numbers) => (numbers.length === 0 ? 0 : Math.max(...numbers)),
  DMIN: (numbers) => (numbers.length === 0 ? 0 : Math.min(...numbers)),
  DPRODUCT: (numbers) => (numbers.length === 0 ? 0 : numbers.reduce((p, x) => p * x, 1)),
  DVAR: (numbers) => variance(numbers, true),
  DVARP: (numbers) => variance(numbers, false),
  DSTDEV: (numbers) => {
    const v = variance(numbers, true);
    return isCellError(v) ? v : Math.sqrt(v);
  },
  DSTDEVP: (numbers) => {
    const v = variance(numbers, false);
    return isCellError(v) ? v : Math.sqrt(v);
  },
};

const ARGS = ['any', 'valueOrError', 'any'] as const;

registerFunctions([
  ...Object.entries(aggregates).map(([name, aggregate]) => ({
    name,
    minArgs: 3,
    maxArgs: 3,
    args: [...ARGS],
    call: (args: readonly Arg[], ctx: CallContext) => {
      const numbers = selectedNumbers(args, ctx);
      return isCellError(numbers) ? numbers : aggregate(numbers);
    },
  })),
  {
    // With the field left empty, every record that meets the criteria counts.
    name: 'DCOUNT',
    minArgs: 3,
    maxArgs: 3,
    args: [...ARGS],
    call: (args, ctx) => {
      const values = selectedValues(args, ctx, true);
      if (isCellError(values)) return values;
      return values.filter((value) => typeof value === 'number').length;
    },
  },
  {
    name: 'DCOUNTA',
    minArgs: 3,
    maxArgs: 3,
    args: [...ARGS],
    call: (args, ctx) => {
      const values = selectedValues(args, ctx, true);
      if (isCellError(values)) return values;
      return values.filter((value) => value !== null).length;
    },
  },
  {
    // Exactly one record must meet the criteria.
    name: 'DGET',
    minArgs: 3,
    maxArgs: 3,
    args: [...ARGS],
    call: (args, ctx) => {
      const values = selectedValues(args, ctx);
      if (isCellError(values)) return values;
      if (values.length === 0) return VALUE;
      if (values.length > 1) return NUM;
      return values[0] ?? null;
    },
  },
]);
