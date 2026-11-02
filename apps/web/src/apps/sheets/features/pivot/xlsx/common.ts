import { dateToSerial, serialToParts, type DateSystem } from '../../../shared/format/dates';
import type { PivotCache } from '../../../shared/model/pivot';
import { cellError, parseError, type CellValue } from '../../../shared/model/values';
import { attr, el, numAttr } from '../../../shared/ooxml/xml';
import { groupLabels } from '../group';
import { itemKey } from '../items';

const OFFICE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const SML = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

export const REL_CACHE_DEFINITION = `${OFFICE_REL}/pivotCacheDefinition`;
export const REL_CACHE_RECORDS = `${OFFICE_REL}/pivotCacheRecords`;
export const REL_PIVOT_TABLE = `${OFFICE_REL}/pivotTable`;

export const CT_CACHE_DEFINITION = `${SML}.pivotCacheDefinition+xml`;
export const CT_CACHE_RECORDS = `${SML}.pivotCacheRecords+xml`;
export const CT_PIVOT_TABLE = `${SML}.pivotTable+xml`;

/** Whether a relationship type is `wanted`, in Transitional or Strict namespaces. */
export const isRelType = (type: string, wanted: string) =>
  type.slice(type.lastIndexOf('/') + 1) === wanted.slice(wanted.lastIndexOf('/') + 1);

/** A date serial as `.xlsx`'s xsd:dateTime, as `2024-01-05T00:00:00`. */
export function serialToIso(serial: number, system: DateSystem): string {
  const p = serialToParts(serial, system);
  if (!p) return '1900-01-01T00:00:00';
  const two = (n: number) => String(n).padStart(2, '0');
  return `${String(p.year).padStart(4, '0')}-${two(p.month)}-${two(p.day)}T${two(p.hour)}:${two(p.minute)}:${two(p.second)}`;
}

/** An xsd:dateTime as a date serial. */
export function isoToSerial(text: string, system: DateSystem): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?))?/.exec(text);
  if (!m) return undefined;
  const day = dateToSerial(Number(m[1]), Number(m[2]), Number(m[3]), system);
  if (day === undefined) return undefined;
  const time = (Number(m[4] ?? 0) * 3600 + Number(m[5] ?? 0) * 60 + Number(m[6] ?? 0)) / 86400;
  return day + time;
}

/** A source column's distinct values in the order first seen: its `sharedItems`. */
export function sharedValues(cache: PivotCache, field: number): CellValue[] {
  const seen = new Set<string>();
  const out: CellValue[] = [];
  for (const record of cache.records) {
    const value = record[field] ?? null;
    const key = itemKey(value);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

/**
 * A field's items as `.xlsx` numbers them, which `pivotField` items point
 * at: a grouped field's group labels, or the column's shared items.
 */
export function cacheItemValues(cache: PivotCache, field: number, system: DateSystem): CellValue[] {
  const group = cache.fields[field]?.group;
  return group ? groupLabels(group, system) : sharedValues(cache, field);
}

/** A cache item as `<s>`, `<n>`, `<d>`, `<b>`, `<e>` or `<m>` (missing). */
export function itemXml(value: CellValue, asDate: boolean, system: DateSystem): string {
  if (value === null) return el('m');
  if (typeof value === 'string') return el('s', { v: value });
  if (typeof value === 'boolean') return el('b', { v: value });
  if (typeof value === 'number')
    return asDate ? el('d', { v: serialToIso(value, system) }) : el('n', { v: value });
  return el('e', { v: value.error });
}

/** A cache item read back. */
export function readItem(node: Element, system: DateSystem): CellValue {
  const v = attr(node, 'v');
  switch (node.localName) {
    case 's':
      return v ?? '';
    case 'n':
      return numAttr(node, 'v') ?? 0;
    case 'b':
      return v === '1' || v === 'true';
    case 'd':
      return v === null ? null : (isoToSerial(v, system) ?? v);
    case 'e':
      return parseError(v ?? '') ?? cellError('#N/A');
    default:
      return null;
  }
}
