import {
  createPivotField,
  createPivotTable,
  VALUES_FIELD,
  type PivotCache,
  type PivotCacheField,
  type PivotDataField,
  type PivotTable,
} from '../../shared/model/pivot';
import { summaryLabel, type SummaryFunction } from '../../shared/model/summary';
import type { Workbook } from '../../shared/model/workbook';
import { cacheFromWorkbook, type TableResolver } from './cache';
import { refreshGroups } from './group';
import { fieldItems, fieldKind } from './items';

/**
 * Changes to a PivotTable's layout, as the PivotTable Fields pane makes
 * them: each takes a table and gives a new one.
 */

/** The four areas of the Fields pane: Filters, Columns, Rows and Values. */
export type PivotArea = 'pages' | 'cols' | 'rows' | 'data';

/** A field's place in an area: in Values, the index of the value field. */
export interface AreaSlot {
  area: PivotArea;
  index: number;
}

const FIELD_AREAS = ['pages', 'cols', 'rows'] as const;

/** A field's name in the table: its custom name, else the cache's. */
export function fieldName(cache: PivotCache, table: PivotTable, field: number): string {
  if (field === VALUES_FIELD) return table.options.dataCaption;
  return table.fields[field]?.name ?? cache.fields[field]?.name ?? '';
}

/** Sum for a field of only numbers (or nothing), else Count, as Excel picks for Values. */
export function defaultFunction(cache: PivotCache, field: number): SummaryFunction {
  const kind = fieldKind(cache, field);
  return kind === 'number' || kind === 'date' || kind === 'blank' ? 'sum' : 'count';
}

/** "Sum of Sales", made unique among the table's value fields as Excel does ("Sum of Sales2"). */
export function uniqueDataName(table: PivotTable, base: string, skip = -1): string {
  const taken = new Set(table.data.filter((_, i) => i !== skip).map((d) => d.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const name = `${base}${String(n)}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}

/** The automatic name of a value field: "Sum of Sales". */
export function autoDataName(cache: PivotCache, fn: SummaryFunction, field: number): string {
  return `${summaryLabel(fn)} of ${cache.fields[field]?.name ?? ''}`;
}

/** Puts Values in the columns once there are two value fields, and takes it out below two. */
export function placeValues(table: PivotTable): PivotTable {
  const placed = table.rows.includes(VALUES_FIELD) || table.cols.includes(VALUES_FIELD);
  if (table.data.length >= 2 && !placed) return { ...table, cols: [...table.cols, VALUES_FIELD] };
  if (table.data.length < 2 && placed)
    return {
      ...table,
      rows: table.rows.filter((f) => f !== VALUES_FIELD),
      cols: table.cols.filter((f) => f !== VALUES_FIELD),
    };
  return table;
}

function insertAt<T>(list: readonly T[], item: T, index?: number): T[] {
  const out = [...list];
  out.splice(index === undefined ? out.length : Math.max(0, Math.min(index, out.length)), 0, item);
  return out;
}

/** Takes a field out of Filters, Columns and Rows (not Values). */
function withoutField(table: PivotTable, field: number): PivotTable {
  return {
    ...table,
    rows: table.rows.filter((f) => f !== field),
    cols: table.cols.filter((f) => f !== field),
    pages: table.pages.filter((f) => f !== field),
  };
}

/**
 * Adds a field to an area, at `index` or last. A field is in only one of
 * Filters, Columns and Rows, so adding it to one moves it from another;
 * in Values it may be added any number of times.
 */
export function addField(
  cache: PivotCache,
  table: PivotTable,
  field: number,
  area: PivotArea,
  index?: number,
): PivotTable {
  if (area === 'data') {
    if (field === VALUES_FIELD) return table;
    const fn = defaultFunction(cache, field);
    const data: PivotDataField = {
      field,
      name: uniqueDataName(table, autoDataName(cache, fn, field)),
      fn,
      showAs: 'normal',
    };
    return placeValues({ ...table, data: insertAt(table.data, data, index) });
  }
  if (field === VALUES_FIELD && area === 'pages') return table;
  const moved = withoutField(table, field);
  return { ...moved, [area]: insertAt(moved[area], field, index) };
}

/** Takes the field at a slot out; taking out Values takes out every value field. */
export function removeField(table: PivotTable, slot: AreaSlot): PivotTable {
  if (slot.area === 'data')
    return placeValues({ ...table, data: table.data.filter((_, i) => i !== slot.index) });
  const field = table[slot.area][slot.index];
  if (field === VALUES_FIELD)
    return placeValues({ ...withoutField(table, VALUES_FIELD), data: [] });
  return { ...table, [slot.area]: table[slot.area].filter((_, i) => i !== slot.index) };
}

/**
 * Moves a field from one slot to another, as dragging in the pane or Move
 * Up, Move Down and Move to … do. A value field dragged out of Values
 * becomes that field on the new area; a field dragged into Values is
 * added as a value field.
 */
export function moveField(
  cache: PivotCache,
  table: PivotTable,
  from: AreaSlot,
  to: AreaSlot,
): PivotTable {
  if (from.area === 'data' && to.area === 'data') {
    const moving = table.data[from.index];
    if (!moving) return table;
    const rest = table.data.filter((_, i) => i !== from.index);
    return { ...table, data: insertAt(rest, moving, to.index) };
  }
  if (from.area === 'data') {
    const moving = table.data[from.index];
    if (!moving) return table;
    return addField(cache, removeField(table, from), moving.field, to.area, to.index);
  }
  const field = table[from.area][from.index];
  if (field === undefined) return table;
  if (to.area === 'data') return addField(cache, removeField(table, from), field, 'data', to.index);
  if (field === VALUES_FIELD && to.area === 'pages') return table;
  const rest = { ...table, [from.area]: table[from.area].filter((_, i) => i !== from.index) };
  return { ...rest, [to.area]: insertAt(rest[to.area], field, to.index) };
}

/** Whether a field is anywhere in the table: the tick in the Fields pane. */
export function fieldUsed(table: PivotTable, field: number): boolean {
  return (
    FIELD_AREAS.some((area) => table[area].includes(field)) ||
    table.data.some((d) => d.field === field)
  );
}

/**
 * Ticking a field in the list: a field of numbers goes to Values, any
 * other to Rows. Unticking takes it out of every area.
 */
export function toggleField(
  cache: PivotCache,
  table: PivotTable,
  field: number,
  checked: boolean,
): PivotTable {
  if (!checked)
    return placeValues({
      ...withoutField(table, field),
      data: table.data.filter((d) => d.field !== field),
    });
  if (fieldUsed(table, field)) return table;
  return addField(cache, table, field, fieldKind(cache, field) === 'number' ? 'data' : 'rows');
}

/**
 * Value Field Settings' Summarize Values By: the new function, renaming
 * the field when it still has its automatic name.
 */
export function setDataField(
  cache: PivotCache,
  table: PivotTable,
  index: number,
  changes: Partial<PivotDataField>,
): PivotTable {
  const current = table.data[index];
  if (!current) return table;
  let next = { ...current, ...changes };
  const autoName =
    current.name ===
    uniqueDataName(
      { ...table, data: table.data.slice(0, index) },
      autoDataName(cache, current.fn, current.field),
    );
  if (changes.name === undefined && changes.fn && autoName)
    next = {
      ...next,
      name: uniqueDataName(table, autoDataName(cache, changes.fn, current.field), index),
    };
  else if (changes.name !== undefined)
    next = { ...next, name: uniqueDataName(table, changes.name, index) };
  return { ...table, data: table.data.map((d, i) => (i === index ? next : d)) };
}

/** Where a new PivotTable goes, and what it reads. */
export interface NewPivot {
  cache: PivotCache;
  table: PivotTable;
}

/** Insert > PivotTable: a cache read from the source, and an empty table at `location`. */
export function newPivot(
  workbook: Workbook,
  source: PivotCache['source'],
  location: { row: number; col: number },
  name: string,
  cacheId: number,
  resolveTable?: TableResolver,
): NewPivot {
  const cache = cacheFromWorkbook(workbook, cacheId, source, resolveTable);
  return { cache, table: createPivotTable(name, cacheId, location, cache.fields.length) };
}

/**
 * Refresh: reads the source again, keeping the table's layout. Fields are
 * matched by name, so columns that moved keep their places and settings;
 * fields no longer in the source leave the table, as Excel drops them.
 * Grouped fields are kept and their Auto bounds follow the new data.
 */
export function refreshPivot(
  workbook: Workbook,
  cache: PivotCache,
  tables: readonly PivotTable[],
  resolveTable?: TableResolver,
): { cache: PivotCache; tables: PivotTable[] } {
  const fresh = cacheFromWorkbook(workbook, cache.id, cache.source, resolveTable);
  const byName = new Map(fresh.fields.map((f, i) => [f.name.toLowerCase(), i]));
  const map = new Map<number, number>();
  const fields: PivotCacheField[] = [...fresh.fields];
  cache.fields.forEach((old, i) => {
    const base = old.group?.base;
    if (base === undefined || base === i) {
      const at = byName.get(old.name.toLowerCase());
      if (at === undefined) return;
      map.set(i, at);
      const freshField = fields[at];
      if (old.group && freshField)
        fields[at] = { ...freshField, group: { ...old.group, base: at } };
    }
  });
  cache.fields.forEach((old, i) => {
    const base = old.group?.base;
    if (base === undefined || base === i) return;
    const newBase = map.get(base);
    if (newBase === undefined || !old.group) return;
    map.set(i, fields.length);
    fields.push({ ...old, group: { ...old.group, base: newBase } });
  });
  const next = refreshGroups({ ...cache, fields, records: fresh.records });
  const remap = (list: readonly number[]) =>
    list.flatMap((f) => {
      if (f === VALUES_FIELD) return [f];
      const to = map.get(f);
      return to === undefined ? [] : [to];
    });
  const out = tables.map((table) => {
    const options = Array.from({ length: fields.length }, () => createPivotField());
    table.fields.forEach((opts, i) => {
      const to = map.get(i);
      if (to !== undefined) options[to] = opts;
    });
    return placeValues({
      ...table,
      rows: remap(table.rows),
      cols: remap(table.cols),
      pages: remap(table.pages),
      data: table.data.flatMap((d) => {
        const to = map.get(d.field);
        if (to === undefined) return [];
        const baseField = d.baseField === undefined ? undefined : map.get(d.baseField);
        return [{ ...d, field: to, ...(baseField === undefined ? {} : { baseField }) }];
      }),
      fields: options,
      filters: table.filters.flatMap((f) => {
        const to = map.get(f.field);
        return to === undefined ? [] : [{ ...f, field: to }];
      }),
    });
  });
  return { cache: next, tables: out };
}

/** One suggestion in Recommended PivotTables. */
export interface Recommendation {
  title: string;
  rows: number[];
  cols: number[];
  data: PivotDataField[];
}

/**
 * Recommended PivotTables: each category field (text with repeats, or
 * dates) summed by each number field, plus counts of the categories,
 * the fewest-item categories first, as Excel's suggestions read.
 */
export function recommendPivots(cache: PivotCache, max = 10): Recommendation[] {
  const sourceFields = cache.fields.map((_, i) => i).filter((i) => !cache.fields[i]?.group);
  const numbers = sourceFields.filter((f) => fieldKind(cache, f) === 'number');
  const categories = sourceFields
    .filter((f) => {
      const kind = fieldKind(cache, f);
      if (kind !== 'text' && kind !== 'date' && kind !== 'mixed') return false;
      const count = fieldItems(cache, f).items.length;
      return count > 1 && count < Math.max(2, cache.records.length);
    })
    .sort((a, b) => fieldItems(cache, a).items.length - fieldItems(cache, b).items.length);
  const out: Recommendation[] = [];
  const name = (f: number) => cache.fields[f]?.name ?? '';
  for (const category of categories)
    for (const number of numbers) {
      const data = {
        field: number,
        name: autoDataName(cache, 'sum', number),
        fn: 'sum' as const,
        showAs: 'normal' as const,
      };
      out.push({
        title: `${data.name} by ${name(category)}`,
        rows: [category],
        cols: [],
        data: [data],
      });
    }
  for (const category of categories) {
    const data = {
      field: category,
      name: autoDataName(cache, 'count', category),
      fn: 'count' as const,
      showAs: 'normal' as const,
    };
    out.push({
      title: `${data.name} by ${name(category)}`,
      rows: [category],
      cols: [],
      data: [data],
    });
  }
  if (categories.length >= 2 && numbers.length) {
    const [outer = 0, inner = 0] = categories;
    const number = numbers[0] ?? 0;
    const data = {
      field: number,
      name: autoDataName(cache, 'sum', number),
      fn: 'sum' as const,
      showAs: 'normal' as const,
    };
    out.splice(1, 0, {
      title: `${data.name} by ${name(outer)} and ${name(inner)}`,
      rows: [outer],
      cols: [inner],
      data: [data],
    });
  }
  return out.slice(0, max);
}

/** A recommendation laid on an empty table. */
export function applyRecommendation(table: PivotTable, rec: Recommendation): PivotTable {
  return placeValues({
    ...table,
    rows: [...rec.rows],
    cols: [...rec.cols],
    pages: [],
    data: rec.data.map((d) => ({ ...d })),
  });
}
