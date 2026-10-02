import {
  dayKey,
  type Checklist,
  type ChecklistSelection,
  type DateMonth,
  type DateYear,
} from './checklist';

/** A box's tick: on, off, or filled in part for a branch ticked in part. */
export type Tick = boolean | 'mixed';

function tickOf(keys: readonly string[], ticked: ReadonlySet<string>): Tick {
  const count = keys.filter((key) => ticked.has(key)).length;
  return count === 0 ? false : count === keys.length ? true : 'mixed';
}

/** The day keys under a year, or under one of its months. */
export function daysUnder(year: DateYear, month?: DateMonth): string[] {
  const months = month ? [month] : year.months;
  return months.flatMap((m) => m.days.map((day) => dayKey(year.year, m.month, day)));
}

/** The tick of a year or month of the date tree. */
export function branchTick(selection: ChecklistSelection, year: DateYear, month?: DateMonth): Tick {
  return tickOf(daysUnder(year, month), selection.days);
}

/** The tick of (Select All) over what `checklist` lists. */
export function allTick(checklist: Checklist, selection: ChecklistSelection): Tick {
  const values = checklist.values.map((item) => item.text.toLowerCase());
  const days = checklist.dates.flatMap((year) => daysUnder(year));
  const on =
    values.filter((key) => selection.values.has(key)).length +
    days.filter((key) => selection.days.has(key)).length +
    (checklist.blanks && selection.blank ? 1 : 0);
  const total = values.length + days.length + (checklist.blanks ? 1 : 0);
  return on === 0 ? false : on === total ? true : 'mixed';
}

/** Ticks or clears everything `checklist` lists, leaving other ticks alone. */
export function tickAll(
  checklist: Checklist,
  selection: ChecklistSelection,
  on: boolean,
): ChecklistSelection {
  const values = new Set(selection.values);
  const days = new Set(selection.days);
  for (const item of checklist.values) toggle(values, item.text.toLowerCase(), on);
  for (const year of checklist.dates) for (const key of daysUnder(year)) toggle(days, key, on);
  return { values, days, blank: checklist.blanks ? on : selection.blank };
}

function toggle(set: Set<string>, key: string, on: boolean): void {
  if (on) set.add(key);
  else set.delete(key);
}

/** Ticks or clears one value, by the text it shows. */
export function tickValue(
  selection: ChecklistSelection,
  text: string,
  on: boolean,
): ChecklistSelection {
  const values = new Set(selection.values);
  toggle(values, text.toLowerCase(), on);
  return { ...selection, values };
}

/** Ticks or clears days of the date tree (a year's, a month's or one). */
export function tickDays(
  selection: ChecklistSelection,
  keys: readonly string[],
  on: boolean,
): ChecklistSelection {
  const days = new Set(selection.days);
  for (const key of keys) toggle(days, key, on);
  return { ...selection, days };
}

/** Whether anything is ticked, which OK needs. */
export function anyTicked(selection: ChecklistSelection): boolean {
  return selection.blank || selection.values.size > 0 || selection.days.size > 0;
}

/** Two selections together, for Add current selection to filter. */
export function joinSelections(a: ChecklistSelection, b: ChecklistSelection): ChecklistSelection {
  return {
    values: new Set([...a.values, ...b.values]),
    days: new Set([...a.days, ...b.days]),
    blank: a.blank || b.blank,
  };
}
