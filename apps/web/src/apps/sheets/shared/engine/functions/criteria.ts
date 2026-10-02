import { isCellError, parseError, type CellError } from '../../model/values';
import { RefValue, type Area, type Scalar } from '../calcValues';
import { compareText, compareValues, numbersEqual, textToNumber } from '../coerce';

import type { CallContext } from './registry';

/**
 * The criteria of COUNTIF, SUMIF, AVERAGEIF and their -IFS forms: a value
 * to match, or text with an operator (`">5"`, `"<>apple"`, `"=a*"`).
 */
export interface Criteria {
  /** Whether a cell's value meets the criteria; null is an empty cell. */
  test(value: Scalar): boolean;
  /** Whether empty cells meet it, so ranges can be counted without visiting every blank. */
  readonly matchesBlank: boolean;
}

type Op = '=' | '<>' | '<' | '>' | '<=' | '>=';

/** Whether text holds `*` or `?` wildcards (not escaped with `~`). */
export function hasWildcards(text: string): boolean {
  return /(^|[^~])(~~)*[*?]/.test(text);
}

/**
 * A case-insensitive pattern for text with Excel's wildcards: `*` any run
 * of characters, `?` one character, `~` before `*`, `?` or `~` the
 * character itself.
 */
export function wildcardRegExp(pattern: string): RegExp {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern.charAt(i);
    const next = pattern.charAt(i + 1);
    if (ch === '~' && (next === '*' || next === '?' || next === '~')) {
      source += `\\${next}`;
      i++;
    } else if (ch === '*') source += '[\\s\\S]*';
    else if (ch === '?') source += '[\\s\\S]';
    else source += ch.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  }
  return new RegExp(`^${source}$`, 'i');
}

function orderTest(op: Op, order: number): boolean {
  switch (op) {
    case '<':
      return order < 0;
    case '>':
      return order > 0;
    case '<=':
      return order <= 0;
    case '>=':
      return order >= 0;
    case '=':
      return order === 0;
    default:
      return order !== 0;
  }
}

function build(test: (value: Scalar) => boolean): Criteria {
  return { test, matchesBlank: test(null) };
}

function numberCriteria(op: Op, target: number): Criteria {
  if (op === '=' || op === '<>') {
    const equal = (value: Scalar): boolean => {
      if (typeof value === 'number') return numbersEqual(value, target);
      if (typeof value === 'string') {
        const n = textToNumber(value);
        return n !== undefined && numbersEqual(n, target);
      }
      return false;
    };
    return build(op === '=' ? equal : (value) => !equal(value));
  }
  return build((value) => typeof value === 'number' && orderTest(op, compareValues(value, target)));
}

function errorCriteria(op: Op, target: CellError): Criteria {
  const equal = (value: Scalar) => value === target;
  return build(op === '<>' ? (value) => !equal(value) : op === '=' ? equal : () => false);
}

function textCriteria(op: Op, target: string): Criteria {
  if (op === '=' || op === '<>') {
    const pattern = hasWildcards(target) ? wildcardRegExp(target) : undefined;
    const unescaped = target.replace(/~([*?~])/g, '$1');
    const equal = (value: Scalar): boolean =>
      typeof value === 'string' &&
      (pattern ? pattern.test(value) : compareText(value, unescaped) === 0);
    return build(op === '=' ? equal : (value) => !equal(value));
  }
  return build((value) => typeof value === 'string' && orderTest(op, compareText(value, target)));
}

/**
 * Reads COUNTIF-style criteria:
 *
 * - A number, logical or error matches cells equal to it (numbers also
 *   match text that reads as the same number).
 * - Text may start with `=`, `<>`, `<`, `>`, `<=` or `>=`; the rest is
 *   read as a number, logical, error or text. Text compares ignoring case,
 *   with `*`, `?` and `~` wildcards for `=` and `<>`.
 * - `""` matches empty cells and empty text, `"="` only empty cells, and
 *   `"<>"` any cell that isn't empty.
 * - An empty criteria cell is 0, as in Excel.
 */
export function parseCriteria(criteria: Scalar): Criteria {
  if (criteria === null) return numberCriteria('=', 0);
  if (typeof criteria === 'number') return numberCriteria('=', criteria);
  if (typeof criteria === 'boolean') return build((value) => value === criteria);
  if (isCellError(criteria)) return errorCriteria('=', criteria);
  const m = /^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(criteria);
  const op = (m?.[1] ?? '=') as Op;
  const operand = m?.[2] ?? '';
  const explicit = m?.[1] !== undefined;
  if (operand === '') {
    if (op === '=')
      return explicit
        ? build((value) => value === null)
        : build((value) => value === null || value === '');
    if (op === '<>') return build((value) => value !== null);
    return textCriteria(op, '');
  }
  const n = textToNumber(operand);
  if (n !== undefined) return numberCriteria(op, n);
  const upper = operand.toUpperCase();
  if (upper === 'TRUE' || upper === 'FALSE') {
    const target = upper === 'TRUE';
    return build(
      (value) => typeof value === 'boolean' && orderTest(op, compareValues(value, target)),
    );
  }
  const error = parseError(operand);
  if (error) return errorCriteria(op, error);
  return textCriteria(op, operand);
}

/** A condition of a -IFS function: criteria over a range. */
export interface Condition {
  area: Area;
  criteria: Criteria;
}

/** An area of the same size as `like`, starting at `area`'s top left, as SUMIF sizes sum_range. */
export function sizedLike(area: Area, like: Area): Area {
  return {
    sheetId: area.sheetId,
    top: area.top,
    left: area.left,
    bottom: area.top + (like.bottom - like.top),
    right: area.left + (like.right - like.left),
  };
}

function meetsAll(ctx: CallContext, conditions: readonly Condition[], dRow: number, dCol: number) {
  for (const { area, criteria } of conditions)
    if (!criteria.test(ctx.cellValue(area.sheetId, area.top + dRow, area.left + dCol)))
      return false;
  return true;
}

/** Visits the offsets of the stored cells in an area. */
function forEachStored(
  ctx: CallContext,
  area: Area,
  visit: (dRow: number, dCol: number) => unknown,
) {
  ctx.forEachValue(new RefValue([area]), (_value, row, col) => {
    visit(row - area.top, col - area.left);
  });
}

/**
 * How many positions meet every condition; the areas must be the same
 * size. Costs the stored cells, not the size of the areas.
 */
export function countMatches(ctx: CallContext, conditions: readonly Condition[]): number {
  const first = conditions.find((condition) => !condition.criteria.matchesBlank);
  let count = 0;
  if (first) {
    forEachStored(ctx, first.area, (dRow, dCol) => {
      if (meetsAll(ctx, conditions, dRow, dCol)) count++;
    });
    return count;
  }
  // Every condition matches blanks: count the positions where a stored value fails.
  const failing = new Set<string>();
  for (const { area } of conditions)
    forEachStored(ctx, area, (dRow, dCol) => {
      const key = `${dRow},${dCol}`;
      if (!failing.has(key) && !meetsAll(ctx, conditions, dRow, dCol)) failing.add(key);
    });
  const sample = conditions[0]?.area;
  if (!sample) return 0;
  return (sample.bottom - sample.top + 1) * (sample.right - sample.left + 1) - failing.size;
}

/**
 * Visits the offsets that meet every condition and where `target` (SUMIF's
 * sum_range) holds something, as SUMIF and AVERAGEIF need.
 */
export function forEachMatch(
  ctx: CallContext,
  conditions: readonly Condition[],
  target: Area,
  visit: (dRow: number, dCol: number) => unknown,
): void {
  const first = conditions.find((condition) => !condition.criteria.matchesBlank);
  forEachStored(ctx, first?.area ?? target, (dRow, dCol) => {
    if (meetsAll(ctx, conditions, dRow, dCol)) visit(dRow, dCol);
  });
}
