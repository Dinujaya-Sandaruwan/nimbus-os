import { compareText } from '../../shared/engine/coerce';
import { wildcardRegExp } from '../../shared/engine/functions/criteria';
import type { PivotFilter, PivotFilterType, PivotTable } from '../../shared/model/pivot';
import type { CellValue } from '../../shared/model/values';
import type { PivotItem } from './items';

/** Label Filters and Value Filters as the field drop-down's menus list them. */
export const LABEL_FILTERS: readonly { type: PivotFilterType; label: string }[] = [
  { type: 'captionEqual', label: 'Equals...' },
  { type: 'captionNotEqual', label: 'Does Not Equal...' },
  { type: 'captionBeginsWith', label: 'Begins With...' },
  { type: 'captionNotBeginsWith', label: 'Does Not Begin With...' },
  { type: 'captionEndsWith', label: 'Ends With...' },
  { type: 'captionNotEndsWith', label: 'Does Not End With...' },
  { type: 'captionContains', label: 'Contains...' },
  { type: 'captionNotContains', label: 'Does Not Contain...' },
  { type: 'captionGreaterThan', label: 'Greater Than...' },
  { type: 'captionGreaterThanOrEqual', label: 'Greater Than Or Equal To...' },
  { type: 'captionLessThan', label: 'Less Than...' },
  { type: 'captionLessThanOrEqual', label: 'Less Than Or Equal To...' },
  { type: 'captionBetween', label: 'Between...' },
  { type: 'captionNotBetween', label: 'Not Between...' },
];

export const VALUE_FILTERS: readonly { type: PivotFilterType; label: string }[] = [
  { type: 'valueEqual', label: 'Equals...' },
  { type: 'valueNotEqual', label: 'Does Not Equal...' },
  { type: 'valueGreaterThan', label: 'Greater Than...' },
  { type: 'valueGreaterThanOrEqual', label: 'Greater Than Or Equal To...' },
  { type: 'valueLessThan', label: 'Less Than...' },
  { type: 'valueLessThanOrEqual', label: 'Less Than Or Equal To...' },
  { type: 'valueBetween', label: 'Between...' },
  { type: 'valueNotBetween', label: 'Not Between...' },
  { type: 'count', label: 'Top 10...' },
];

/** Whether a filter tests labels; the rest test a value field's totals. */
export function isLabelFilter(type: PivotFilterType): boolean {
  return type.startsWith('caption');
}

function compareLabel(item: PivotItem, operand: string | number): number {
  if (typeof item.value === 'number' && typeof operand === 'number')
    return item.value === operand ? 0 : item.value < operand ? -1 : 1;
  return compareText(item.label, String(operand));
}

/** Whether an item passes a label filter: text matches ignore case and take * ? ~ wildcards. */
export function passesLabelFilter(filter: PivotFilter, item: PivotItem): boolean {
  const text = String(filter.value1);
  const match = (pattern: string) => wildcardRegExp(pattern).test(item.label);
  const between = () => {
    const low = compareLabel(item, filter.value1);
    const high = compareLabel(item, filter.value2 ?? filter.value1);
    return low >= 0 && high <= 0;
  };
  switch (filter.type) {
    case 'captionEqual':
      return match(text);
    case 'captionNotEqual':
      return !match(text);
    case 'captionBeginsWith':
      return match(`${text}*`);
    case 'captionNotBeginsWith':
      return !match(`${text}*`);
    case 'captionEndsWith':
      return match(`*${text}`);
    case 'captionNotEndsWith':
      return !match(`*${text}`);
    case 'captionContains':
      return match(`*${text}*`);
    case 'captionNotContains':
      return !match(`*${text}*`);
    case 'captionGreaterThan':
      return compareLabel(item, filter.value1) > 0;
    case 'captionGreaterThanOrEqual':
      return compareLabel(item, filter.value1) >= 0;
    case 'captionLessThan':
      return compareLabel(item, filter.value1) < 0;
    case 'captionLessThanOrEqual':
      return compareLabel(item, filter.value1) <= 0;
    case 'captionBetween':
      return between();
    case 'captionNotBetween':
      return !between();
    default:
      return true;
  }
}

/**
 * Which of a parent's items pass a value filter, given each item's total
 * for the filter's value field. Top 10 keeps the top (or bottom) N items,
 * the items making up N percent of the total, or the items reaching a sum
 * of N, largest first; ties at the cut stay in.
 */
export function passingValues(filter: PivotFilter, totals: readonly CellValue[]): boolean[] {
  const n = Number(filter.value1);
  const m = Number(filter.value2 ?? filter.value1);
  const numberAt = (i: number) => {
    const v = totals[i];
    return typeof v === 'number' ? v : undefined;
  };
  if (filter.type === 'count' || filter.type === 'percent' || filter.type === 'sum') {
    const top = filter.top !== false;
    const order = totals
      .map((_, i) => i)
      .filter((i) => numberAt(i) !== undefined)
      .sort((a, b) => ((numberAt(b) ?? 0) - (numberAt(a) ?? 0)) * (top ? 1 : -1));
    const pass = totals.map(() => false);
    const whole = order.reduce((sum, i) => sum + (numberAt(i) ?? 0), 0);
    const goal = filter.type === 'percent' ? (whole * n) / 100 : n;
    let taken = 0;
    let running = 0;
    let last: number | undefined;
    for (const i of order) {
      const v = numberAt(i) ?? 0;
      if (filter.type === 'count') {
        if (taken >= n && v !== last) break;
      } else if (taken > 0 && running >= goal) break;
      pass[i] = true;
      taken++;
      running += v;
      last = v;
    }
    return pass;
  }
  return totals.map((_, i) => {
    const v = numberAt(i);
    if (v === undefined) return false;
    switch (filter.type) {
      case 'valueEqual':
        return v === n;
      case 'valueNotEqual':
        return v !== n;
      case 'valueGreaterThan':
        return v > n;
      case 'valueGreaterThanOrEqual':
        return v >= n;
      case 'valueLessThan':
        return v < n;
      case 'valueLessThanOrEqual':
        return v <= n;
      case 'valueBetween':
        return v >= Math.min(n, m) && v <= Math.max(n, m);
      case 'valueNotBetween':
        return v < Math.min(n, m) || v > Math.max(n, m);
      default:
        return true;
    }
  });
}

/**
 * Applies a filter from the field's drop-down. A field holds one filter,
 * replacing any before it; with Allow multiple filters per field, one
 * label filter and one value filter.
 */
export function setFieldFilter(table: PivotTable, filter: PivotFilter): PivotTable {
  const kind = isLabelFilter(filter.type);
  const kept = table.filters.filter(
    (f) =>
      f.field !== filter.field || (table.options.multipleFilters && isLabelFilter(f.type) !== kind),
  );
  return { ...table, filters: [...kept, filter] };
}

/** Clear Filter From "Field": its label and value filters, and its unticked items. */
export function clearFieldFilters(table: PivotTable, field: number): PivotTable {
  const options = table.fields[field];
  return {
    ...table,
    filters: table.filters.filter((f) => f.field !== field),
    fields: options
      ? table.fields.map((o, i) => (i === field ? { ...o, hidden: [], pageItem: undefined } : o))
      : table.fields,
  };
}

/** Whether a field has anything to clear: a filter, or unticked items. */
export function fieldFiltered(table: PivotTable, field: number): boolean {
  const options = table.fields[field];
  return (
    table.filters.some((f) => f.field === field) ||
    Boolean(options?.hidden.length) ||
    options?.pageItem !== undefined
  );
}
