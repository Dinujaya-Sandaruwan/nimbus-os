import { serialToParts, type DateSystem } from '../../shared/format/dates';
import { formatValue } from '../../shared/format/numberFormat';
import type {
  DateGroupBy,
  PivotCache,
  PivotFieldGroup,
  PivotTable,
} from '../../shared/model/pivot';
import { createPivotField } from '../../shared/model/pivot';
import { isCellError, type CellValue } from '../../shared/model/values';

/** A grouped value: its label, and where it sorts among the group's items. */
export interface GroupedValue {
  label: string;
  order: number;
}

/** Why a selection can't be grouped, in Excel's words. */
export const CANNOT_GROUP = 'Cannot group that selection.';

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** The date units in the Grouping dialog's By list, finest first. */
export const DATE_UNITS: readonly { id: DateGroupBy; label: string }[] = [
  { id: 'seconds', label: 'Seconds' },
  { id: 'minutes', label: 'Minutes' },
  { id: 'hours', label: 'Hours' },
  { id: 'days', label: 'Days' },
  { id: 'months', label: 'Months' },
  { id: 'quarters', label: 'Quarters' },
  { id: 'years', label: 'Years' },
];

const monthName = (month: number): string => SHORT_MONTHS[month - 1] ?? '';

const unitRank = (by: DateGroupBy) => DATE_UNITS.findIndex((unit) => unit.id === by);

function general(n: number): string {
  return formatValue(n, 'General').text;
}

function shortDate(serial: number, system: DateSystem): string {
  return formatValue(serial, 'm/d/yyyy', { dateSystem: system }).text;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Which item of a grouped field a value falls in, labelled as Excel's
 * PivotTables label them: "0-9" for number ranges, "2024", "Qtr1", "Jan",
 * "5-Jan" or "12 AM" for dates, with "<0" and ">100" for values outside
 * Starting at and Ending at. Undefined for a blank; text and other values
 * that can't be grouped give undefined too.
 */
export function groupValue(
  group: PivotFieldGroup,
  value: CellValue,
  system: DateSystem = 1900,
): GroupedValue | undefined {
  if (typeof value !== 'number') return undefined;
  const { start, end, interval } = group;
  if (group.by === 'range') {
    if (value < start) return { label: `<${general(start)}`, order: -Infinity };
    if (value > end) return { label: `>${general(end)}`, order: Infinity };
    const k = Math.floor((value - start) / interval + 1e-9);
    const low = start + k * interval;
    // Whole-number steps label their ranges inclusively: 0-9, 10-19.
    const whole = Number.isInteger(start) && Number.isInteger(interval);
    const high = whole ? low + interval - 1 : low + interval;
    return { label: `${general(low)}-${general(high)}`, order: k };
  }
  // Dates group from Starting at up to, not including, Ending at.
  if (value < start) return { label: `<${shortDate(start, system)}`, order: -Infinity };
  if (value >= end) return { label: `>${shortDate(end, system)}`, order: Infinity };
  const parts = serialToParts(value, system);
  if (!parts) return undefined;
  switch (group.by) {
    case 'years':
      return { label: String(parts.year), order: parts.year };
    case 'quarters': {
      const quarter = Math.ceil(parts.month / 3);
      return { label: `Qtr${String(quarter)}`, order: quarter };
    }
    case 'months':
      return { label: monthName(parts.month), order: parts.month };
    case 'days': {
      if (interval <= 1) {
        const label = `${String(parts.day)}-${monthName(parts.month)}`;
        return { label, order: parts.month * 32 + parts.day };
      }
      const k = Math.floor((Math.floor(value) - Math.floor(start)) / interval);
      const low = Math.floor(start) + k * interval;
      const label = `${shortDate(low, system)} - ${shortDate(low + interval - 1, system)}`;
      return { label, order: k };
    }
    case 'hours': {
      const hour = parts.hour % 12 || 12;
      return { label: `${String(hour)} ${parts.hour < 12 ? 'AM' : 'PM'}`, order: parts.hour };
    }
    case 'minutes':
      return { label: `:${pad(parts.minute)}`, order: parts.minute };
    case 'seconds':
      return { label: `:${pad(parts.second)}`, order: parts.second };
  }
}

/** The labels of every item a group can have, in order: what `.xlsx` lists as its groupItems. */
export function groupLabels(group: PivotFieldGroup, system: DateSystem = 1900): string[] {
  const { start, end, interval } = group;
  const below = (text: string) => `<${text}`;
  const above = (text: string) => `>${text}`;
  if (group.by === 'range') {
    const labels = [below(general(start))];
    for (let low = start; low <= end + 1e-9; low += interval)
      labels.push(groupValue(group, low, system)?.label ?? '');
    labels.push(above(general(end)));
    return labels;
  }
  const inner: string[] = [];
  switch (group.by) {
    case 'years': {
      const first = serialToParts(start, system)?.year ?? 1900;
      const last = serialToParts(Math.max(start, end - 1e-9), system)?.year ?? first;
      for (let year = first; year <= last; year++) inner.push(String(year));
      break;
    }
    case 'quarters':
      inner.push('Qtr1', 'Qtr2', 'Qtr3', 'Qtr4');
      break;
    case 'months':
      inner.push(...SHORT_MONTHS);
      break;
    case 'days':
      if (interval <= 1) {
        // Every day of a leap year, as Excel lists them.
        const days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        days.forEach((count, m) => {
          for (let d = 1; d <= count; d++) inner.push(`${String(d)}-${monthName(m + 1)}`);
        });
      } else {
        for (let low = Math.floor(start); low < end; low += interval)
          inner.push(groupValue(group, low, system)?.label ?? '');
      }
      break;
    case 'hours':
      for (let h = 0; h < 24; h++) inner.push(`${String(h % 12 || 12)} ${h < 12 ? 'AM' : 'PM'}`);
      break;
    case 'minutes':
    case 'seconds':
      for (let n = 0; n < 60; n++) inner.push(`:${pad(n)}`);
      break;
  }
  return [below(shortDate(start, system)), ...inner, above(shortDate(end, system))];
}

/** The smallest and largest numbers in a cache field, or undefined when it holds text. */
export function fieldBounds(
  cache: PivotCache,
  field: number,
): { min: number; max: number } | undefined {
  let min = Infinity;
  let max = -Infinity;
  for (const record of cache.records) {
    const value = record[field] ?? null;
    if (value === null) continue;
    if (typeof value !== 'number' || isCellError(value)) return undefined;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return min <= max ? { min, max } : undefined;
}

/** What the Grouping dialog applies. */
export type GroupSpec =
  | {
      type: 'number';
      start: number;
      end: number;
      interval: number;
      autoStart: boolean;
      autoEnd: boolean;
    }
  | {
      type: 'date';
      start: number;
      end: number;
      autoStart: boolean;
      autoEnd: boolean;
      /** The units ticked in By. */
      units: DateGroupBy[];
      /** Number of days, when Days is the only unit. */
      days: number;
    };

/**
 * What the Grouping dialog proposes for a field: its numbers' range with a
 * step of 10, or for dates from the first day to the day after the last,
 * by months. Undefined when the field can't be grouped.
 */
export function defaultGroupSpec(
  cache: PivotCache,
  field: number,
  isDate: boolean,
): GroupSpec | undefined {
  const bounds = fieldBounds(cache, field);
  if (!bounds) return undefined;
  if (!isDate)
    return {
      type: 'number',
      start: bounds.min,
      end: bounds.max,
      interval: 10,
      autoStart: true,
      autoEnd: true,
    };
  return {
    type: 'date',
    start: Math.floor(bounds.min),
    end: Math.floor(bounds.max) + 1,
    autoStart: true,
    autoEnd: true,
    units: ['months'],
    days: 1,
  };
}

const UNIT_NAMES: Record<DateGroupBy, string> = {
  seconds: 'Seconds',
  minutes: 'Minutes',
  hours: 'Hours',
  days: 'Days',
  months: 'Months',
  quarters: 'Quarters',
  years: 'Years',
};

function uniqueName(cache: PivotCache, name: string): string {
  const taken = new Set(cache.fields.map((field) => field.name.toUpperCase()));
  let unique = name;
  for (let n = 2; taken.has(unique.toUpperCase()); n++) unique = `${name}${String(n)}`;
  return unique;
}

/** Removes a field's grouping, and any fields grouped from it, from a cache and its PivotTables. */
export function ungroupField(
  cache: PivotCache,
  tables: readonly PivotTable[],
  field: number,
): { cache: PivotCache; tables: PivotTable[] } {
  const base = cache.fields[field]?.group?.base ?? field;
  const drop = new Set<number>();
  cache.fields.forEach((entry, index) => {
    if (index !== base && entry.group?.base === base) drop.add(index);
  });
  const remap = (index: number) =>
    index < 0 ? index : index - [...drop].filter((gone) => gone < index).length;
  const fields = cache.fields
    .map((entry, index) => (index === base ? { ...entry, group: undefined } : entry))
    .filter((_, index) => !drop.has(index))
    .map(({ group, ...rest }) => (group ? { ...rest, group } : rest));
  const keep = (index: number) => !drop.has(index);
  const nextTables = tables.map((table) => ({
    ...table,
    rows: table.rows.filter(keep).map(remap),
    cols: table.cols.filter(keep).map(remap),
    pages: table.pages.filter(keep).map(remap),
    data: table.data.filter((d) => keep(d.field)).map((d) => ({ ...d, field: remap(d.field) })),
    fields: table.fields
      .filter((_, index) => keep(index))
      .map((options, index) =>
        index === remap(base) ? { ...options, hidden: [], collapsed: [] } : options,
      ),
    filters: table.filters
      .filter((filter) => keep(filter.field))
      .map((filter) => ({ ...filter, field: remap(filter.field) })),
  }));
  return { cache: { ...cache, fields }, tables: nextTables };
}

/**
 * Groups a field as the Grouping dialog does, in a cache and every
 * PivotTable built on it. Numbers group into ranges; dates by the units
 * ticked, the finest kept on the field itself and each coarser one added as
 * a new field (Years, Quarters) placed before it wherever it is used.
 * Throws Excel's message when the field holds text.
 */
export function groupField(
  cache: PivotCache,
  tables: readonly PivotTable[],
  field: number,
  spec: GroupSpec,
): { cache: PivotCache; tables: PivotTable[] } {
  const base = cache.fields[field]?.group?.base ?? field;
  if (!fieldBounds(cache, base)) throw new Error(CANNOT_GROUP);
  const cleared = ungroupField(cache, tables, field);
  const fields = [...cleared.cache.fields];
  const common = {
    base,
    start: spec.start,
    end: spec.end,
    autoStart: spec.autoStart,
    autoEnd: spec.autoEnd,
  };
  if (spec.type === 'number') {
    fields[base] = {
      name: '',
      ...fields[base],
      group: { ...common, by: 'range', interval: spec.interval },
    };
    return { cache: { ...cleared.cache, fields }, tables: cleared.tables };
  }
  const units = [...new Set(spec.units)].sort((a, b) => unitRank(a) - unitRank(b));
  if (!units.length) throw new Error(CANNOT_GROUP);
  const [finest, ...coarser] = units;
  const interval = units.length === 1 && finest === 'days' ? Math.max(1, spec.days) : 1;
  fields[base] = {
    name: '',
    ...fields[base],
    group: { ...common, by: finest ?? 'months', interval },
  };
  // Coarsest first, as Excel lists Years before Quarters.
  const added: number[] = [];
  for (const by of coarser.reverse()) {
    const name = uniqueName({ ...cleared.cache, fields }, UNIT_NAMES[by]);
    added.push(fields.length);
    fields.push({ name, group: { ...common, by, interval: 1 } });
  }
  const place = (area: number[]) => {
    const at = area.indexOf(base);
    return at < 0 ? area : [...area.slice(0, at), ...added, ...area.slice(at)];
  };
  const nextTables = cleared.tables.map((table) => {
    const layout = table.fields[base]?.layout ?? 'compact';
    return {
      ...table,
      rows: place(table.rows),
      cols: place(table.cols),
      fields: [...table.fields, ...added.map(() => createPivotField(layout))],
    };
  });
  return { cache: { ...cleared.cache, fields }, tables: nextTables };
}

/**
 * A group's Starting at and Ending at refreshed from the data, where Auto
 * is ticked, as Refresh does.
 */
export function refreshGroups(cache: PivotCache): PivotCache {
  const fields = cache.fields.map((entry) => {
    const group = entry.group;
    if (!group || (!group.autoStart && !group.autoEnd)) return entry;
    const bounds = fieldBounds(cache, group.base);
    if (!bounds) return entry;
    const isDate = group.by !== 'range';
    const start = group.autoStart ? (isDate ? Math.floor(bounds.min) : bounds.min) : group.start;
    const end = group.autoEnd ? (isDate ? Math.floor(bounds.max) + 1 : bounds.max) : group.end;
    return { ...entry, group: { ...group, start, end } };
  });
  return { ...cache, fields };
}
