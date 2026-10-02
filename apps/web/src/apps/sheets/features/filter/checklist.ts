import type {
  AutoFilter,
  DateGroup,
  FilterCriteria,
  ValuesFilter,
} from '../../shared/model/filter';
import type { Sheet } from '../../shared/model/sheet';
import type { CellValue } from '../../shared/model/values';

import { rowsShownByOthers } from './applyFilter';
import { cellLook, type FilterContext } from './cellLook';
import { inDateGroup, wildcardRegExp } from './criteria';

/**
 * The drop-down's checklist: the values a column shows in the rows other
 * columns' filters leave, each once, dates gathered into a tree of years,
 * months and days, and (Blanks) when some are empty.
 */

/** A value of the list, by the text it shows. */
export interface ChecklistValue {
  text: string;
  value: CellValue;
}

export interface DateMonth {
  /** 1 to 12. */
  month: number;
  days: number[];
}

export interface DateYear {
  year: number;
  months: DateMonth[];
}

/** What a column holds most of, which picks Text, Number or Date Filters. */
export type ColumnKind = 'text' | 'number' | 'date';

export interface Checklist {
  values: ChecklistValue[];
  dates: DateYear[];
  blanks: boolean;
  kind: ColumnKind;
}

/** What is ticked: values by their text in lower case, days as `year-month-day`. */
export interface ChecklistSelection {
  values: Set<string>;
  days: Set<string>;
  blank: boolean;
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const dayKey = (year: number, month: number, day: number) => `${year}-${month}-${day}`;

const RANK = { number: 0, string: 1, boolean: 2, object: 3 } as const;

function compareItems(a: ChecklistValue, b: ChecklistValue): number {
  const ra = a.value === null ? 4 : RANK[typeof a.value as keyof typeof RANK];
  const rb = b.value === null ? 4 : RANK[typeof b.value as keyof typeof RANK];
  if (ra !== rb) return ra - rb;
  if (typeof a.value === 'number' && typeof b.value === 'number') return a.value - b.value;
  return a.text.localeCompare(b.text, 'en', { sensitivity: 'base', numeric: false });
}

/** The checklist of column `col` (from 0 in the filter range). */
export function columnChecklist(
  sheet: Sheet,
  filter: AutoFilter,
  col: number,
  ctx: FilterContext,
): Checklist {
  const sheetCol = filter.range.left + col;
  const values = new Map<string, ChecklistValue>();
  const years = new Map<number, Map<number, Set<number>>>();
  let blanks = false;
  let numbers = 0;
  let dates = 0;
  let texts = 0;
  for (const row of rowsShownByOthers(sheet, filter, col, ctx)) {
    const look = cellLook(sheet, row, sheetCol, ctx);
    if (look.text === '') {
      blanks = true;
      continue;
    }
    if (look.date) {
      dates++;
      const { year, month, day } = look.date;
      const months = years.get(year) ?? new Map<number, Set<number>>();
      years.set(year, months);
      const days = months.get(month) ?? new Set<number>();
      months.set(month, days);
      days.add(day);
      continue;
    }
    if (typeof look.value === 'number') numbers++;
    else texts++;
    const key = look.text.toLowerCase();
    if (!values.has(key)) values.set(key, { text: look.text, value: look.value });
  }
  const kind: ColumnKind =
    dates > numbers && dates > texts ? 'date' : numbers > texts ? 'number' : 'text';
  return {
    values: [...values.values()].sort(compareItems),
    dates: [...years.entries()]
      .sort(([a], [b]) => a - b)
      .map(([year, months]) => ({
        year,
        months: [...months.entries()]
          .sort(([a], [b]) => a - b)
          .map(([month, days]) => ({ month, days: [...days].sort((a, b) => a - b) })),
      })),
    blanks,
    kind,
  };
}

function allDays(checklist: Checklist): string[] {
  return checklist.dates.flatMap(({ year, months }) =>
    months.flatMap(({ month, days }) => days.map((day) => dayKey(year, month, day))),
  );
}

/** Everything ticked, as (Select All) leaves it. */
export function selectAll(checklist: Checklist): ChecklistSelection {
  return {
    values: new Set(checklist.values.map((item) => item.text.toLowerCase())),
    days: new Set(allDays(checklist)),
    blank: checklist.blanks,
  };
}

/** What the column's filter ticks: all of it unless it is a checklist filter. */
export function selectionFor(
  checklist: Checklist,
  criteria: FilterCriteria | undefined,
): ChecklistSelection {
  if (criteria?.kind !== 'values') return selectAll(checklist);
  const days = new Set<string>();
  for (const { year, months } of checklist.dates)
    for (const { month, days: list } of months)
      for (const day of list) {
        const date = { year, month, day, hour: 0, minute: 0, second: 0, millisecond: 0 };
        if (criteria.dates.some((group) => inDateGroup(date, group)))
          days.add(dayKey(year, month, day));
      }
  const wanted = new Set(criteria.values.map((value) => value.toLowerCase()));
  return {
    values: new Set(
      checklist.values.map((item) => item.text.toLowerCase()).filter((text) => wanted.has(text)),
    ),
    days,
    blank: criteria.blank && checklist.blanks,
  };
}

/** Whether every item is ticked, so OK leaves the column unfiltered. */
export function isAllSelected(checklist: Checklist, selection: ChecklistSelection): boolean {
  return (
    checklist.values.every((item) => selection.values.has(item.text.toLowerCase())) &&
    allDays(checklist).every((day) => selection.days.has(day)) &&
    (!checklist.blanks || selection.blank)
  );
}

/**
 * The checklist filter the ticks make, ticked days gathered into whole
 * months and years where they can be; undefined when all are ticked.
 */
export function criteriaFrom(
  checklist: Checklist,
  selection: ChecklistSelection,
): ValuesFilter | undefined {
  if (isAllSelected(checklist, selection)) return undefined;
  const dates: DateGroup[] = [];
  for (const { year, months } of checklist.dates) {
    const ticked = (month: number, day: number) => selection.days.has(dayKey(year, month, day));
    const full = (m: DateMonth) => m.days.every((day) => ticked(m.month, day));
    if (months.every(full)) {
      dates.push({ grouping: 'year', year });
      continue;
    }
    for (const m of months) {
      if (full(m)) dates.push({ grouping: 'month', year, month: m.month });
      else
        for (const day of m.days)
          if (ticked(m.month, day)) dates.push({ grouping: 'day', year, month: m.month, day });
    }
  }
  return {
    kind: 'values',
    values: checklist.values
      .filter((item) => selection.values.has(item.text.toLowerCase()))
      .map((item) => item.text),
    blank: selection.blank,
    dates,
  };
}

/**
 * The checklist cut down to what the search box matches, anywhere in an
 * item's text, with `?` and `*` as wildcards. Dates match by year, month
 * name or day.
 */
export function searchChecklist(checklist: Checklist, query: string): Checklist {
  if (!query.trim()) return checklist;
  const pattern = wildcardRegExp(query.trim(), false);
  const dates = checklist.dates
    .map(({ year, months }) => {
      if (pattern.test(String(year))) return { year, months };
      const kept = months
        .map(({ month, days }) =>
          pattern.test(MONTH_NAMES[month - 1] ?? '')
            ? { month, days }
            : { month, days: days.filter((day) => pattern.test(String(day))) },
        )
        .filter((m) => m.days.length);
      return { year, months: kept };
    })
    .filter((y) => y.months.length);
  return {
    values: checklist.values.filter((item) => pattern.test(item.text)),
    dates,
    blanks: false,
    kind: checklist.kind,
  };
}
