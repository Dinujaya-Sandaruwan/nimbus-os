import { serialToParts } from '../../shared/format/dates';
import { translateFormula } from '../../shared/engine/translate';
import type { RangeRef } from '../../shared/model/address';
import { getCell, usedRange } from '../../shared/model/cells';
import type { CustomOperator } from '../../shared/model/filter';
import type { Sheet } from '../../shared/model/sheet';
import type { CellValue } from '../../shared/model/values';

import { cellLook, type FilterContext } from './cellLook';
import { conditionTest, type ConditionTest } from './criteria';

/**
 * Data > Advanced: filtering a list by a criteria range typed on the
 * sheet. The criteria range's first row names fields of the list; each
 * row under it is one set of conditions that must all hold, and a list row
 * passes when any set does. A condition is what a cell holds: `>5`,
 * `<>Done`, `=Ann` (exactly), or plain text, which matches text beginning
 * with it. A condition under a header that names no field is a computed
 * criterion: a formula true or false for the list's first data row,
 * worked out again for each row.
 */

/** Excel's message when Copy to names a column the list doesn't have. */
export const EXTRACT_NAME_MESSAGE = 'The extract range has a missing or invalid field name.';

/** Excel's message when the list range has no header row over data. */
export const LIST_RANGE_MESSAGE =
  'The command requires at least two rows of source data. You cannot use the command on a selection in only one row.';

/** Excel's message when a range box of Advanced Filter holds no reference. */
export const REFERENCE_MESSAGE = "Reference isn't valid.";

export interface AdvancedFilterRequest {
  /** The list: its header row and the records under it. */
  list: RangeRef;
  /** The criteria: field names over rows of conditions; undefined lets every record through. */
  criteria?: RangeRef;
  /**
   * Copy to another location: where the extract goes. A single cell, or
   * a row with no names, takes every field; a row of field names takes
   * those, in its order. Undefined filters the list in place.
   */
  copyTo?: RangeRef;
  /** Unique records only: leave out records that repeat an earlier one. */
  unique: boolean;
  /**
   * Works out a computed criterion's formula (without `=`), its relative
   * references already moved to the record's row. Without it computed
   * criteria let every record through.
   */
  evaluate?: (formula: string) => CellValue;
}

/** One cell an extract writes. */
export interface ExtractCell {
  row: number;
  col: number;
  value: CellValue;
  style: number | undefined;
}

export type AdvancedFilterResult =
  | {
      kind: 'inPlace';
      /** Records to hide as filtered, and to show (`showFilterResult` takes these). */
      hidden: Set<number>;
      shown: Set<number>;
    }
  | {
      kind: 'copy';
      /** Cleared first: the extract columns from the header down to the sheet's last used row. */
      clear: RangeRef;
      /** The header and the records that pass, in list order. */
      cells: ExtractCell[];
      /** Where the extract landed, header included (Excel names it Extract). */
      extract: RangeRef;
    }
  | { error: string };

const OPERATORS: readonly (readonly [string, CustomOperator])[] = [
  ['<>', 'notEqual'],
  ['>=', 'greaterThanOrEqual'],
  ['<=', 'lessThanOrEqual'],
  ['=', 'equal'],
  ['>', 'greaterThan'],
  ['<', 'lessThan'],
];

/** A criteria cell's condition: an operator and its operand, or plain text as Begins With. */
export function parseCriterion(
  value: CellValue,
): { operator: CustomOperator; value: string } | undefined {
  if (value === null) return undefined;
  if (typeof value === 'number') return { operator: 'equal', value: String(value) };
  if (typeof value === 'boolean') return { operator: 'equal', value: value ? 'TRUE' : 'FALSE' };
  if (typeof value !== 'string') return { operator: 'equal', value: value.error };
  if (value === '') return undefined;
  for (const [prefix, operator] of OPERATORS)
    if (value.startsWith(prefix)) return { operator, value: value.slice(prefix.length) };
  return { operator: 'equal', value: `${value}*` };
}

const headerText = (sheet: Sheet, row: number, col: number, ctx: FilterContext) =>
  cellLook(sheet, row, col, ctx).text.trim().toLowerCase();

/** The list's fields by their header text, lower case, to its sheet column. */
function fieldsOf(sheet: Sheet, list: RangeRef, ctx: FilterContext): Map<string, number> {
  const fields = new Map<string, number>();
  for (let col = list.left; col <= list.right; col++) {
    const name = headerText(sheet, list.top, col, ctx);
    if (name && !fields.has(name)) fields.set(name, col);
  }
  return fields;
}

type RecordTest = (row: number) => boolean;

function criteriaTest(
  sheet: Sheet,
  request: AdvancedFilterRequest,
  fields: Map<string, number>,
  ctx: FilterContext,
): RecordTest {
  const { criteria, list, evaluate } = request;
  if (!criteria || criteria.bottom <= criteria.top) return () => true;
  const year = serialToParts(ctx.today, ctx.dateSystem)?.year ?? 2000;
  const first = list.top + 1;
  const sets: RecordTest[] = [];
  for (let row = criteria.top + 1; row <= criteria.bottom; row++) {
    const tests: RecordTest[] = [];
    for (let col = criteria.left; col <= criteria.right; col++) {
      const cell = getCell(sheet, row, col);
      const field = fields.get(headerText(sheet, criteria.top, col, ctx));
      if (field === undefined) {
        const formula = cell?.formula;
        if (formula === undefined || !evaluate) {
          if (cell && cell.value !== null && formula === undefined) tests.push(() => false);
          continue;
        }
        tests.push((record) => {
          const result = evaluate(translateFormula(formula, record - first, 0));
          return result === true || (typeof result === 'number' && result !== 0);
        });
        continue;
      }
      const condition = parseCriterion(cell?.value ?? null);
      if (!condition) continue;
      const test: ConditionTest = conditionTest(condition, ctx.dateSystem, year);
      tests.push((record) => test(cellLook(sheet, record, field, ctx)));
    }
    sets.push((record) => tests.every((test) => test(record)));
  }
  return (record) => sets.some((test) => test(record));
}

/** Keeps the first of each run of records that look the same across `cols`. */
function uniqueRows(sheet: Sheet, rows: number[], cols: number[], ctx: FilterContext): number[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = cols.map((col) => cellLook(sheet, row, col, ctx).text.toLowerCase()).join('\u0000');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Works Advanced Filter out on `sheet`. It changes nothing: an in-place
 * result goes to `showFilterResult`, and a copy's cells are written by
 * the host (values and formats, after clearing `clear`).
 */
export function advancedFilter(
  sheet: Sheet,
  request: AdvancedFilterRequest,
  ctx: FilterContext,
): AdvancedFilterResult {
  const { list, copyTo } = request;
  if (list.bottom <= list.top) return { error: LIST_RANGE_MESSAGE };
  const fields = fieldsOf(sheet, list, ctx);
  const test = criteriaTest(sheet, request, fields, ctx);
  const records: number[] = [];
  for (let row = list.top + 1; row <= list.bottom; row++) if (test(row)) records.push(row);

  const allCols: number[] = [];
  for (let col = list.left; col <= list.right; col++) allCols.push(col);

  if (!copyTo) {
    const passing = request.unique ? uniqueRows(sheet, records, allCols, ctx) : records;
    const shown = new Set(passing);
    const hidden = new Set<number>();
    for (let row = list.top + 1; row <= list.bottom; row++) if (!shown.has(row)) hidden.add(row);
    return { kind: 'inPlace', hidden, shown };
  }

  let cols = allCols;
  const names: string[] = [];
  for (let col = copyTo.left; col <= copyTo.right; col++)
    names.push(headerText(sheet, copyTo.top, col, ctx));
  if (names.some(Boolean)) {
    const picked: number[] = [];
    for (const name of names) {
      const field = name ? fields.get(name) : undefined;
      if (field === undefined) return { error: EXTRACT_NAME_MESSAGE };
      picked.push(field);
    }
    cols = picked;
  }
  const passing = request.unique ? uniqueRows(sheet, records, cols, ctx) : records;
  const cells: ExtractCell[] = [];
  [list.top, ...passing].forEach((source, i) =>
    cols.forEach((col, j) => {
      const cell = getCell(sheet, source, col);
      if (cell && (cell.value !== null || cell.style !== undefined))
        cells.push({
          row: copyTo.top + i,
          col: copyTo.left + j,
          value: cell.value,
          style: cell.style,
        });
    }),
  );
  const right = copyTo.left + cols.length - 1;
  const bottom = copyTo.top + passing.length;
  const used = usedRange(sheet);
  return {
    kind: 'copy',
    clear: {
      top: copyTo.top,
      left: copyTo.left,
      bottom: Math.max(bottom, used?.bottom ?? bottom),
      right,
    },
    cells,
    extract: { top: copyTo.top, left: copyTo.left, bottom, right },
  };
}
