import type { DateSystem, DateTimeParts } from '../../shared/format/dates';
import { readNumberText } from '../../shared/format/parseInput';
import type {
  CustomCondition,
  CustomFilter,
  DateGroup,
  ValuesFilter,
} from '../../shared/model/filter';

import type { CellLook } from './cellLook';

/**
 * Whether a cell passes one condition, as Excel's AutoFilter tests it:
 * the checklist matches what the cell shows, ignoring case; Custom
 * AutoFilter compares numbers as numbers and text with wildcards.
 */

/** Whether `text` holds a `?` or `*` that isn't escaped with `~`. */
export function hasWildcards(text: string): boolean {
  return /(^|[^~])(~~)*[?*]/.test(text);
}

/**
 * A pattern with Excel's wildcards as a regular expression ignoring case:
 * `?` is one character, `*` any run of them, and `~` makes the character
 * after it literal. `whole` matches all of the text, else any part of it.
 */
export function wildcardRegExp(pattern: string, whole = true): RegExp {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i] ?? '';
    if (char === '~' && i + 1 < pattern.length) {
      i++;
      source += escapeRegExp(pattern[i] ?? '');
    } else if (char === '*') source += '[\\s\\S]*';
    else if (char === '?') source += '[\\s\\S]';
    else source += escapeRegExp(char);
  }
  return new RegExp(whole ? `^${source}$` : source, 'i');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Text compared as Excel sorts it: ignoring case, minding accents. */
export function compareText(a: string, b: string): number {
  return a.localeCompare(b, 'en', { sensitivity: 'accent' });
}

/** A typed criterion as the number it stands for (a date as its serial), if it is one. */
export function criterionNumber(
  text: string,
  dateSystem: DateSystem,
  year: number,
): number | undefined {
  return readNumberText(text, dateSystem, { year });
}

/** A Custom AutoFilter condition, worked out once for testing many cells. */
export type ConditionTest = (look: CellLook) => boolean;

/**
 * A test for one condition. Equals and Does Not Equal match what a cell
 * shows, or its number; with wildcards they match text only, and empty
 * they match blank cells. Greater and less than compare numbers with a
 * number and text with text, and fail on blanks.
 */
export function conditionTest(
  condition: CustomCondition,
  dateSystem: DateSystem,
  year: number,
): ConditionTest {
  const { operator, value } = condition;
  const number = criterionNumber(value, dateSystem, year);
  if (operator === 'equal' || operator === 'notEqual') {
    const equal = equalityTest(value, number);
    return operator === 'equal' ? equal : (look) => !equal(look);
  }
  const holds = (order: number) =>
    operator === 'greaterThan'
      ? order > 0
      : operator === 'greaterThanOrEqual'
        ? order >= 0
        : operator === 'lessThan'
          ? order < 0
          : order <= 0;
  if (number !== undefined)
    return (look) => typeof look.value === 'number' && holds(look.value - number);
  return (look) => typeof look.value === 'string' && holds(compareText(look.value, value));
}

function equalityTest(value: string, number: number | undefined): ConditionTest {
  if (value === '') return (look) => look.text === '';
  if (hasWildcards(value)) {
    const pattern = wildcardRegExp(value);
    return (look) => typeof look.value === 'string' && pattern.test(look.text);
  }
  const literal = wildcardRegExp(value);
  return (look) =>
    (number !== undefined && look.value === number) ||
    (look.text !== '' && literal.test(look.text));
}

/** A test for a whole Custom AutoFilter: both conditions, or either. */
export function customTest(
  filter: CustomFilter,
  dateSystem: DateSystem,
  year: number,
): ConditionTest {
  const tests = filter.conditions.map((condition) => conditionTest(condition, dateSystem, year));
  if (!tests.length) return () => true;
  return filter.and
    ? (look) => tests.every((test) => test(look))
    : (look) => tests.some((test) => test(look));
}

/** Whether a date falls in a ticked branch of the checklist's date tree. */
export function inDateGroup(date: DateTimeParts, group: DateGroup): boolean {
  if (date.year !== group.year) return false;
  if (group.grouping === 'year') return true;
  if (date.month !== group.month) return false;
  if (group.grouping === 'month') return true;
  if (date.day !== group.day) return false;
  if (group.grouping === 'day') return true;
  if (date.hour !== group.hour) return false;
  if (group.grouping === 'hour') return true;
  if (date.minute !== group.minute) return false;
  return group.grouping === 'minute' || date.second === group.second;
}

/** A test for the checklist: a ticked value shown, a ticked date, or (Blanks). */
export function valuesTest(filter: ValuesFilter): ConditionTest {
  const values = new Set(filter.values.map((value) => value.toLowerCase()));
  return (look) => {
    if (look.text === '') return filter.blank;
    const { date } = look;
    if (date && filter.dates.some((group) => inDateGroup(date, group))) return true;
    return values.has(look.text.toLowerCase());
  };
}
