import { compareValues } from '../../shared/engine/coerce';
import type { DateSystem } from '../../shared/format/dates';
import { formatValue } from '../../shared/format/numberFormat';
import type { PivotCache } from '../../shared/model/pivot';
import { isCellError, type CellValue } from '../../shared/model/values';
import { groupValue } from './group';

/** What a blank item shows as. */
export const BLANK_LABEL = '(blank)';

/** One distinct value of a field: a row, column or filter item. */
export interface PivotItem {
  /**
   * What the item is remembered by (hidden, collapsed, the filter's choice)
   * and GETPIVOTDATA names it by: the source value, or a group's label.
   */
  value: CellValue;
  /** As the PivotTable shows it. */
  label: string;
  /** Where it sorts: numbers before text before logicals before errors, blanks last. */
  sort: CellValue;
  blank: boolean;
}

/** A field's items, and which item each record has. */
export interface FieldItems {
  items: PivotItem[];
  /** Per record, the index of its item. */
  ofRecord: Int32Array;
}

/**
 * The key two values share when they are the same item: Excel's
 * PivotTables treat "East" and "east" as one, keeping the first seen.
 */
export function itemKey(value: CellValue): string {
  if (value === null) return 'b';
  if (typeof value === 'number') return `n${String(value)}`;
  if (typeof value === 'string') return `s${value.toLowerCase()}`;
  if (typeof value === 'boolean') return value ? 'lT' : 'lF';
  return `e${value.error}`;
}

/** Whether a value is in a list of remembered items. */
export function itemIn(values: readonly CellValue[], value: CellValue): boolean {
  const key = itemKey(value);
  return values.some((entry) => itemKey(entry) === key);
}

/** An item's label for a source value, in the field's number format. */
export function valueLabel(
  value: CellValue,
  numFmt: string | undefined,
  system: DateSystem,
): string {
  if (value === null) return BLANK_LABEL;
  if (typeof value === 'number' && numFmt)
    return formatValue(value, numFmt, { dateSystem: system }).text;
  return formatValue(value, 'General', { dateSystem: system }).text;
}

/** The value of a record's field: its own column, or the column it is grouped from. */
export function recordValue(
  cache: PivotCache,
  record: readonly CellValue[],
  field: number,
): CellValue {
  const group = cache.fields[field]?.group;
  return record[group ? group.base : field] ?? null;
}

/** The items of a cache field and each record's item, in the order first seen. */
export function fieldItems(
  cache: PivotCache,
  field: number,
  system: DateSystem = 1900,
): FieldItems {
  const info = cache.fields[field];
  const group = info?.group;
  const byKey = new Map<string, number>();
  const items: PivotItem[] = [];
  const ofRecord = new Int32Array(cache.records.length);
  cache.records.forEach((record, r) => {
    const raw = recordValue(cache, record, field);
    let item: PivotItem;
    const grouped = group && raw !== null ? groupValue(group, raw, system) : undefined;
    if (grouped)
      item = { value: grouped.label, label: grouped.label, sort: grouped.order, blank: false };
    else
      item = {
        value: raw,
        label: valueLabel(raw, info?.numFmt, system),
        sort: raw,
        blank: raw === null,
      };
    const key = grouped ? `g${grouped.label}` : itemKey(raw);
    let index = byKey.get(key);
    if (index === undefined) {
      index = items.length;
      items.push(item);
      byKey.set(key, index);
    }
    ofRecord[r] = index;
  });
  return { items, ofRecord };
}

/** Orders two items as Sort A to Z does: blanks always last. */
export function compareItems(a: PivotItem, b: PivotItem): number {
  if (a.blank || b.blank) return a.blank === b.blank ? 0 : a.blank ? 1 : -1;
  const errA = isCellError(a.sort);
  const errB = isCellError(b.sort);
  if (errA || errB) return errA === errB ? a.label.localeCompare(b.label) : errA ? 1 : -1;
  const x = a.sort as number | string | boolean;
  const y = b.sort as number | string | boolean;
  if (x === y) return 0;
  // Grouped items' outer ranges sort at the ends.
  if (typeof x === 'number' && typeof y === 'number') return x < y ? -1 : 1;
  return compareValues(x, y);
}

/** What type of values a field holds, for the Fields pane and Values' default. */
export type FieldKind = 'number' | 'date' | 'text' | 'mixed' | 'blank';

const DATE_CODE = /(^|[^"\\])[dmyhs]/i;

/** Whether a number format shows dates or times. */
export function isDateFormat(numFmt: string | undefined): boolean {
  if (!numFmt || numFmt === 'General') return false;
  const bare = numFmt.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
  return DATE_CODE.test(bare);
}

/** What a cache field holds: numbers (dates when its format says so), text, both, or nothing. */
export function fieldKind(cache: PivotCache, field: number): FieldKind {
  const info = cache.fields[field];
  if (info?.group) return 'text';
  let numbers = false;
  let others = false;
  for (const record of cache.records) {
    const value = record[field] ?? null;
    if (value === null) continue;
    if (typeof value === 'number') numbers = true;
    else others = true;
    if (numbers && others) return 'mixed';
  }
  if (numbers) return isDateFormat(info?.numFmt) ? 'date' : 'number';
  return others ? 'text' : 'blank';
}
