import type { DateSystem } from '../../shared/format/dates';
import { VALUES_FIELD, type PivotCache, type PivotTable } from '../../shared/model/pivot';
import { Summary, type SummaryFunction } from '../../shared/model/summary';
import type { CellValue } from '../../shared/model/values';
import { isLabelFilter, passesLabelFilter, passingValues } from './filters';
import { fieldItems, itemIn, recordValue, type FieldItems } from './items';

/**
 * A PivotTable's records after its filters, summed up for every
 * combination of row and column items at every level: what its cells,
 * subtotals, grand totals and Show Values As are read from. Paths are item
 * indices of the real (not Values) fields on an axis, outermost first; the
 * empty path is the grand total.
 */
export interface PivotData {
  cache: PivotCache;
  table: PivotTable;
  system: DateSystem;
  /** The real fields on the rows and columns, outermost first. */
  rowFields: number[];
  colFields: number[];
  /** A field's items, worked out once. */
  items(field: number): FieldItems;
  /** The records that pass the filters, by index. */
  records: number[];
  /** The summary of a value field's values at a row and column path. */
  summary(
    rowPath: readonly number[],
    colPath: readonly number[],
    data: number,
  ): Summary | undefined;
  /** What a value field (or `fn` in its place) gives at a row and column path; null where no records fall. */
  value(
    rowPath: readonly number[],
    colPath: readonly number[],
    data: number,
    fn?: SummaryFunction,
  ): CellValue;
}

export const pathKey = (path: readonly number[]) => path.join(',');

/** Whether a page (filter) field lets a record's item through. */
function pagePasses(table: PivotTable, field: number, value: CellValue): boolean {
  const options = table.fields[field];
  if (!options) return true;
  if (!options.multipleItems && options.pageItem !== undefined)
    return itemIn([options.pageItem], value);
  return !itemIn(options.hidden, value);
}

/** Works out a PivotTable's filtered records and their summaries. */
export function aggregate(
  cache: PivotCache,
  table: PivotTable,
  system: DateSystem = 1900,
): PivotData {
  const memo = new Map<number, FieldItems>();
  const items = (field: number): FieldItems => {
    let found = memo.get(field);
    if (!found) {
      found = fieldItems(cache, field, system);
      memo.set(field, found);
    }
    return found;
  };
  const rowFields = table.rows.filter((field) => field !== VALUES_FIELD);
  const colFields = table.cols.filter((field) => field !== VALUES_FIELD);
  const axisFields = [...rowFields, ...colFields];

  // Hidden items, the filter area's choices and label filters drop records.
  let records = cache.records.map((_, r) => r);
  for (const field of table.pages) {
    const { items: list, ofRecord } = items(field);
    records = records.filter((r) =>
      pagePasses(table, field, list[ofRecord[r] ?? 0]?.value ?? null),
    );
  }
  for (const field of axisFields) {
    const options = table.fields[field];
    const { items: list, ofRecord } = items(field);
    const labelFilters = table.filters.filter((f) => f.field === field && isLabelFilter(f.type));
    if (!options?.hidden.length && !labelFilters.length) continue;
    const passes = list.map(
      (item) =>
        !itemIn(options?.hidden ?? [], item.value) &&
        labelFilters.every((filter) => passesLabelFilter(filter, item)),
    );
    records = records.filter((r) => passes[ofRecord[r] ?? 0]);
  }

  // Value filters test each item's total within its parent, outer fields first.
  for (const fields of [rowFields, colFields]) {
    fields.forEach((field, level) => {
      for (const filter of table.filters) {
        if (filter.field !== field || isLabelFilter(filter.type)) continue;
        const data = table.data[filter.dataField ?? 0];
        if (!data) continue;
        records = valueFilter(
          records,
          fields.slice(0, level + 1),
          filter,
          (r) => recordValue(cache, cache.records[r] ?? [], data.field),
          data.fn,
          items,
        );
      }
    });
  }

  const sums = new Map<string, Map<string, Summary[]>>();
  const dataCount = table.data.length;
  const rowItems = rowFields.map((field) => items(field).ofRecord);
  const colItems = colFields.map((field) => items(field).ofRecord);
  for (const r of records) {
    const record = cache.records[r] ?? [];
    const values = table.data.map((d) => recordValue(cache, record, d.field));
    let rowKey = '';
    for (let i = 0; i <= rowItems.length; i++) {
      if (i > 0) rowKey += (i > 1 ? ',' : '') + String(rowItems[i - 1]?.[r] ?? 0);
      let byCol = sums.get(rowKey);
      if (!byCol) sums.set(rowKey, (byCol = new Map<string, Summary[]>()));
      let colKey = '';
      for (let j = 0; j <= colItems.length; j++) {
        if (j > 0) colKey += (j > 1 ? ',' : '') + String(colItems[j - 1]?.[r] ?? 0);
        let cell = byCol.get(colKey);
        if (!cell) {
          cell = Array.from({ length: Math.max(1, dataCount) }, () => new Summary());
          byCol.set(colKey, cell);
        }
        for (let d = 0; d < dataCount; d++) cell[d]?.add(values[d] ?? null);
        if (!dataCount) cell[0]?.add(1);
      }
    }
  }

  const summary = (rowPath: readonly number[], colPath: readonly number[], data: number) =>
    sums.get(pathKey(rowPath))?.get(pathKey(colPath))?.[data];
  return {
    cache,
    table,
    system,
    rowFields,
    colFields,
    items,
    records,
    summary,
    value(rowPath, colPath, data, fn) {
      const found = summary(rowPath, colPath, data);
      const field = table.data[data];
      if (!found || !field) return null;
      return found.result(fn ?? field.fn);
    },
  };
}

/** Drops the records whose item at the last of `fields` fails a value filter within its parent. */
function valueFilter(
  records: number[],
  fields: readonly number[],
  filter: Parameters<typeof passingValues>[0],
  valueOf: (record: number) => CellValue,
  fn: SummaryFunction,
  items: (field: number) => FieldItems,
): number[] {
  const ofRecord = fields.map((field) => items(field).ofRecord);
  const parentKey = (r: number) =>
    ofRecord
      .slice(0, -1)
      .map((list) => list[r] ?? 0)
      .join(',');
  const own = ofRecord[ofRecord.length - 1];
  if (!own) return records;
  const groups = new Map<string, Map<number, Summary>>();
  for (const r of records) {
    const key = parentKey(r);
    let children = groups.get(key);
    if (!children) groups.set(key, (children = new Map<number, Summary>()));
    const item = own[r] ?? 0;
    let summary = children.get(item);
    if (!summary) children.set(item, (summary = new Summary()));
    summary.add(valueOf(r));
  }
  const keep = new Map<string, Set<number>>();
  for (const [key, children] of groups) {
    const list = [...children];
    const pass = passingValues(
      filter,
      list.map(([, summary]) => summary.result(fn)),
    );
    keep.set(key, new Set(list.filter((_, i) => pass[i]).map(([item]) => item)));
  }
  return records.filter((r) => keep.get(parentKey(r))?.has(own[r] ?? 0));
}
