import type { CellRef } from '../../../shared/model/address';
import { rangeContains } from '../../../shared/model/address';
import { getValue } from '../../../shared/model/cells';
import type { Sheet } from '../../../shared/model/sheet';
import type { DataValidation } from '../../../shared/model/validation';
import { isCellError, type CellValue } from '../../../shared/model/values';
import type { FormulaResult } from '../../../shared/engine/engine';

/**
 * Whether values pass Data Validation, as Excel checks a typed value and
 * as Circle Invalid Data checks what's already in cells.
 */

export interface ValidationContext {
  /** Works out a rule formula, written for cell `base`, at cell `at`, as `Engine.evaluate` does. */
  evaluate: (formula: string, at: CellRef, base: CellRef) => FormulaResult;
}

/** The rule covering a cell: the first in the sheet's list. */
export function ruleAt(
  rules: readonly DataValidation[] | undefined,
  row: number,
  col: number,
): DataValidation | undefined {
  return rules?.find((rule) => rule.ranges.some((range) => rangeContains(range, row, col)));
}

/** The cell a rule's relative references are written for: the top-left of its first range. */
export function ruleBase(rule: DataValidation): CellRef {
  const first = rule.ranges[0];
  return { row: first?.top ?? 0, col: first?.left ?? 0 };
}

const first = (result: FormulaResult): CellValue =>
  Array.isArray(result) ? (result[0]?.[0] ?? null) : result;

const isBlank = (value: CellValue) => value === null || value === '';

/** Splits a literal list (`"Yes,No"`) into its items, untrimmed, as Excel does. */
export function literalItems(formula: string): string[] | undefined {
  const quoted = /^"((?:[^"]|"")*)"$/.exec(formula.trim());
  if (!quoted) return undefined;
  return (quoted[1] ?? '').replace(/""/g, '"').split(',');
}

/** A value as the text Excel compares it by and shows it as in a list. */
export function valueText(value: CellValue): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (isCellError(value)) return value.error;
  return String(value);
}

export interface ListSource {
  items: CellValue[];
  /** True for a literal list, compared case-sensitively by text. */
  literal: boolean;
}

/** A List rule's items: the literal list, or the values its range or formula gives. */
export function listSource(rule: DataValidation, at: CellRef, ctx: ValidationContext): ListSource {
  const literal = literalItems(rule.formula1);
  if (literal) return { items: literal, literal: true };
  const result = ctx.evaluate(rule.formula1, at, ruleBase(rule));
  const items = Array.isArray(result) ? result.flat() : [result];
  return { items, literal: false };
}

/** The drop-down's entries for a List cell, as text. */
export function listItems(rule: DataValidation, at: CellRef, ctx: ValidationContext): string[] {
  return listSource(rule, at, ctx).items.map(valueText);
}

function sameItem(value: CellValue, item: CellValue): boolean {
  if (typeof value === 'string' && typeof item === 'string')
    return value.toLowerCase() === item.toLowerCase();
  return value === item;
}

const COMPARE: Record<DataValidation['operator'], (v: number, a: number, b: number) => boolean> = {
  between: (v, a, b) => v >= a && v <= b,
  notBetween: (v, a, b) => v < a || v > b,
  equal: (v, a) => v === a,
  notEqual: (v, a) => v !== a,
  greaterThan: (v, a) => v > a,
  lessThan: (v, a) => v < a,
  greaterThanOrEqual: (v, a) => v >= a,
  lessThanOrEqual: (v, a) => v <= a,
};

function boundOf(formula: string | undefined, at: CellRef, base: CellRef, ctx: ValidationContext) {
  if (formula === undefined || formula.trim() === '') return undefined;
  const value = first(ctx.evaluate(formula, at, base));
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))
    return Number(value);
  return undefined;
}

/**
 * Whether `value` may go in cell `at` under `rule`. `value` is what the
 * cell would hold: typed numbers, dates and times already turned into
 * numbers, as the grid parses them.
 */
export function checkValidation(
  rule: DataValidation,
  value: CellValue,
  at: CellRef,
  ctx: ValidationContext,
): boolean {
  if (rule.type === 'any') return true;
  if (isBlank(value) && rule.allowBlank) return true;
  const base = ruleBase(rule);

  if (rule.type === 'custom') {
    const result = first(ctx.evaluate(rule.formula1, at, base));
    return result === true || (typeof result === 'number' && result !== 0);
  }
  if (rule.type === 'list') {
    const source = listSource(rule, at, ctx);
    if (source.literal) return source.items.some((item) => valueText(item) === valueText(value));
    // Excel's quirk: with Ignore blank on, a source range holding a blank cell allows anything.
    if (rule.allowBlank && source.items.some(isBlank)) return true;
    return source.items.some((item) => sameItem(value, item));
  }

  let measure: number;
  if (rule.type === 'textLength') {
    if (isCellError(value)) return false;
    measure = valueText(value).length;
  } else {
    if (typeof value !== 'number') return false;
    if (rule.type === 'whole' && !Number.isInteger(value)) return false;
    if ((rule.type === 'date' || rule.type === 'time') && value < 0) return false;
    measure = value;
  }
  const a = boundOf(rule.formula1, at, base, ctx);
  if (a === undefined) return false;
  const two = rule.operator === 'between' || rule.operator === 'notBetween';
  const b = two ? boundOf(rule.formula2, at, base, ctx) : a;
  if (b === undefined) return false;
  return COMPARE[rule.operator](measure, a, b);
}

/** Circle Invalid Data stops at 255 circles, as Excel does. */
export const MAX_CIRCLES = 255;

/**
 * The cells Circle Invalid Data circles: those whose values break their
 * rule. Empty cells count only under rules with Ignore blank off, and
 * only within the sheet's used area.
 */
export function invalidCells(sheet: Sheet, ctx: ValidationContext, limit = MAX_CIRCLES): CellRef[] {
  const rules = sheet.validations ?? [];
  if (!rules.length) return [];
  let bottom = -1;
  let right = -1;
  for (const [row, cols] of sheet.cells) {
    bottom = Math.max(bottom, row);
    for (const col of cols.keys()) right = Math.max(right, col);
  }

  const found: CellRef[] = [];
  const seen = new Set<string>();
  const visit = (rule: DataValidation, row: number, col: number) => {
    const key = `${String(row)},${String(col)}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (ruleAt(rules, row, col) !== rule) return;
    if (!checkValidation(rule, getValue(sheet, row, col), { row, col }, ctx))
      found.push({ row, col });
  };

  for (const rule of rules) {
    for (const range of rule.ranges) {
      if (rule.allowBlank) {
        for (const [row, cols] of sheet.cells) {
          if (row < range.top || row > range.bottom) continue;
          for (const col of cols.keys()) {
            if (col >= range.left && col <= range.right) visit(rule, row, col);
            if (found.length >= limit) return found;
          }
        }
      } else {
        for (let row = range.top; row <= Math.min(range.bottom, bottom); row++)
          for (let col = range.left; col <= Math.min(range.right, right); col++) {
            visit(rule, row, col);
            if (found.length >= limit) return found;
          }
      }
    }
  }
  return found.sort((x, y) => x.row - y.row || x.col - y.col);
}
