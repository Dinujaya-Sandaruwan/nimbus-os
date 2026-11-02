import { parseA1, rangeToA1 } from '../../../shared/model/address';
import type { DateSystem } from '../../../shared/format/dates';
import type {
  DateGroupBy,
  PivotCache,
  PivotCacheField,
  PivotFieldGroup,
  PivotSource,
} from '../../../shared/model/pivot';
import type { CellValue } from '../../../shared/model/values';
import { attr, boolAttr, el, kid, kids, NS, numAttr, part } from '../../../shared/ooxml/xml';
import { DATE_UNITS, groupLabels } from '../group';
import { isDateFormat, itemKey } from '../items';
import { isoToSerial, itemXml, readItem, serialToIso, sharedValues } from './common';

const DAY_MS = 86_400_000;
/** Days from Excel's 1900 epoch to the Unix one, which `refreshedDate` counts from. */
const UNIX_EPOCH = 25_569;

/** The ISO 8601 time `refreshedDate` (an OLE date) stands for. */
export function oleToIso(serial: number): string | undefined {
  const date = new Date(Math.round((serial - UNIX_EPOCH) * DAY_MS));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function isoToOle(iso: string): number | undefined {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? undefined : ms / DAY_MS + UNIX_EPOCH;
}

/** The `sharedItems` of a source column: its values, and what types they are. */
function sharedItemsXml(values: CellValue[], asDate: boolean, system: DateSystem): string {
  let strings = false;
  let numbers = false;
  let others = false;
  let blank = false;
  let integers = true;
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (value === null) blank = true;
    else if (typeof value === 'string') strings = true;
    else if (typeof value === 'number') {
      numbers = true;
      if (!Number.isInteger(value)) integers = false;
      min = Math.min(min, value);
      max = Math.max(max, value);
    } else others = true;
  }
  const types = [strings, numbers, others].filter(Boolean).length;
  const dates = numbers && asDate;
  return el(
    'sharedItems',
    {
      containsSemiMixedTypes: strings || others || blank ? undefined : false,
      containsNonDate: dates && !strings && !others ? false : undefined,
      containsDate: dates || undefined,
      containsString: strings ? undefined : false,
      containsBlank: blank || undefined,
      containsMixedTypes: types > 1 || undefined,
      containsNumber: (numbers && !dates) || undefined,
      containsInteger: (numbers && !dates && integers) || undefined,
      minValue: numbers && !dates ? min : undefined,
      maxValue: numbers && !dates ? max : undefined,
      minDate: dates ? serialToIso(min, system) : undefined,
      maxDate: dates ? serialToIso(max, system) : undefined,
      count: values.length,
    },
    values.map((value) => itemXml(value, asDate, system)),
  );
}

/** Excel's `par`: the next coarser field grouped from the same date field. */
function parentGroup(fields: readonly PivotCacheField[], index: number): number | undefined {
  const group = fields[index]?.group;
  if (!group || group.by === 'range') return undefined;
  const rank = (by: PivotFieldGroup['by']) => DATE_UNITS.findIndex((unit) => unit.id === by);
  let best: number | undefined;
  fields.forEach((field, i) => {
    const other = field.group;
    if (other?.base !== group.base || rank(other.by) <= rank(group.by)) return;
    const current = best === undefined ? undefined : fields[best]?.group;
    if (!current || rank(other.by) < rank(current.by)) best = i;
  });
  return best;
}

function fieldGroupXml(cache: PivotCache, index: number, system: DateSystem): string | undefined {
  const group = cache.fields[index]?.group;
  if (!group) return undefined;
  const range = group.by === 'range';
  const labels = groupLabels(group, system);
  return el(
    'fieldGroup',
    { par: parentGroup(cache.fields, index), base: group.base },
    el('rangePr', {
      autoStart: group.autoStart ? undefined : false,
      autoEnd: group.autoEnd ? undefined : false,
      groupBy: range ? undefined : group.by,
      startNum: range ? group.start : undefined,
      endNum: range ? group.end : undefined,
      startDate: range ? undefined : serialToIso(group.start, system),
      endDate: range ? undefined : serialToIso(group.end, system),
      groupInterval: group.interval === 1 ? undefined : group.interval,
    }),
    el(
      'groupItems',
      { count: labels.length },
      labels.map((label) => el('s', { v: label })),
    ),
  );
}

function sourceXml(source: PivotSource): string {
  return el(
    'cacheSource',
    { type: 'worksheet' },
    source.type === 'table'
      ? el('worksheetSource', { name: source.name })
      : el('worksheetSource', { ref: rangeToA1(source.range), sheet: source.sheet }),
  );
}

/**
 * A cache's `pivotCacheDefinition` part. It always asks Excel to refresh on
 * opening, since the PivotTables are written without the rows and columns
 * Excel would otherwise lay them out from.
 */
export function cacheDefinitionXml(
  cache: PivotCache,
  recordsId: string,
  system: DateSystem,
  numFmtId: (code: string) => number,
): string {
  const refreshed = cache.refreshed === undefined ? undefined : isoToOle(cache.refreshed);
  const fields = cache.fields.map((field, index) => {
    const database = !field.group || field.group.base === index;
    const asDate = isDateFormat(field.numFmt);
    return el(
      'cacheField',
      {
        name: field.name,
        numFmtId: field.numFmt ? numFmtId(field.numFmt) : 0,
        databaseField: database ? undefined : false,
      },
      database ? sharedItemsXml(sharedValues(cache, index), asDate, system) : el('sharedItems'),
      fieldGroupXml(cache, index, system),
    );
  });
  return part(
    el(
      'pivotCacheDefinition',
      {
        xmlns: NS.main,
        'xmlns:r': NS.r,
        'r:id': recordsId,
        refreshOnLoad: true,
        refreshedBy: 'Nimbus Sheets',
        refreshedDate: refreshed,
        createdVersion: 6,
        refreshedVersion: 6,
        minRefreshableVersion: 3,
        recordCount: cache.records.length,
      },
      sourceXml(cache.source),
      el('cacheFields', { count: fields.length }, fields),
    ),
  );
}

/** A cache's `pivotCacheRecords` part: each record's items, by index into the shared items. */
export function cacheRecordsXml(cache: PivotCache): string {
  const database = cache.fields.flatMap((field, index) =>
    !field.group || field.group.base === index ? [index] : [],
  );
  const lookup = database.map((field) => {
    const map = new Map<string, number>();
    sharedValues(cache, field).forEach((value, i) => map.set(itemKey(value), i));
    return map;
  });
  const records = cache.records.map((record) =>
    el(
      'r',
      {},
      database.map((field, i) =>
        el('x', { v: lookup[i]?.get(itemKey(record[field] ?? null)) ?? 0 }),
      ),
    ),
  );
  return part(
    el('pivotCacheRecords', { xmlns: NS.main, 'xmlns:r': NS.r, count: records.length }, records),
  );
}

const GROUP_UNITS = new Set<string>(DATE_UNITS.map((unit) => unit.id));

function readGroup(node: Element | undefined, system: DateSystem): PivotFieldGroup | undefined {
  const range = kid(node, 'rangePr');
  const base = numAttr(node, 'base');
  if (!range || base === undefined) return undefined;
  const by = attr(range, 'groupBy') ?? 'range';
  if (by !== 'range' && !GROUP_UNITS.has(by)) return undefined;
  const date = (name: string) => {
    const text = attr(range, name);
    return text === null ? undefined : isoToSerial(text, system);
  };
  const start = by === 'range' ? numAttr(range, 'startNum') : date('startDate');
  const end = by === 'range' ? numAttr(range, 'endNum') : date('endDate');
  if (start === undefined || end === undefined) return undefined;
  return {
    base,
    by: by as 'range' | DateGroupBy,
    start,
    end,
    autoStart: boolAttr(range, 'autoStart', true),
    autoEnd: boolAttr(range, 'autoEnd', true),
    interval: numAttr(range, 'groupInterval') ?? 1,
  };
}

function readSource(root: Element): PivotSource {
  const source = kid(kid(root, 'cacheSource'), 'worksheetSource');
  const name = attr(source, 'name');
  if (name !== null) return { type: 'table', name };
  const ref = parseA1(attr(source, 'ref') ?? '');
  return {
    type: 'range',
    sheet: attr(source, 'sheet') ?? '',
    range: ref
      ? { top: ref.top, left: ref.left, bottom: ref.bottom, right: ref.right }
      : { top: 0, left: 0, bottom: 0, right: 0 },
  };
}

/**
 * A cache read back from its definition and, when the file saved them, its
 * records. Fields grouped by hand-picked items (Excel's discrete groups)
 * come back ungrouped.
 */
export function readCache(
  id: number,
  definition: Element,
  records: Element | undefined,
  system: DateSystem,
  numFmtCode: (id: number) => string | undefined,
): PivotCache {
  const shared: CellValue[][] = [];
  const database: number[] = [];
  const fields = kids(kid(definition, 'cacheFields'), 'cacheField').map((node, index) => {
    const numFmtId = numAttr(node, 'numFmtId') ?? 0;
    const field: PivotCacheField = { name: attr(node, 'name') ?? '' };
    const code = numFmtId ? numFmtCode(numFmtId) : undefined;
    if (code && code !== 'General') field.numFmt = code;
    const group = readGroup(kid(node, 'fieldGroup'), system);
    if (group) field.group = group;
    if (boolAttr(node, 'databaseField', true)) database.push(index);
    shared[index] = kids(kid(node, 'sharedItems')).map((item) => readItem(item, system));
    return field;
  });
  const rows = kids(records, 'r').map((r) => {
    const record: CellValue[] = [];
    kids(r).forEach((node, i) => {
      const field = database[i];
      if (field === undefined) return;
      record[field] =
        node.localName === 'x'
          ? (shared[field]?.[numAttr(node, 'v') ?? -1] ?? null)
          : readItem(node, system);
    });
    return database.map((field) => record[field] ?? null);
  });
  const refreshed = numAttr(definition, 'refreshedDate');
  const cache: PivotCache = {
    id,
    source: readSource(definition),
    fields,
    records: rows,
    refreshOnLoad: boolAttr(definition, 'refreshOnLoad', false),
  };
  const iso = refreshed === undefined ? undefined : oleToIso(refreshed);
  if (iso) cache.refreshed = iso;
  return cache;
}
