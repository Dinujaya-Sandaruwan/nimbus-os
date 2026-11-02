import type { PivotFilter, PivotFilterType } from '../../../shared/model/pivot';
import { attr, boolAttr, el, kid, numAttr } from '../../../shared/ooxml/xml';

const TOP10 = new Set<PivotFilterType>(['count', 'percent', 'sum']);

/** The comparison each filter type ends in, as autoFilter operators. */
const OPERATORS: Partial<Record<string, string>> = {
  NotEqual: 'notEqual',
  NotBeginsWith: 'notEqual',
  NotEndsWith: 'notEqual',
  NotContains: 'notEqual',
  GreaterThan: 'greaterThan',
  GreaterThanOrEqual: 'greaterThanOrEqual',
  LessThan: 'lessThan',
  LessThanOrEqual: 'lessThanOrEqual',
};

function customFilters(filter: PivotFilter): string {
  const condition = filter.type.replace(/^(caption|value)/, '');
  const v1 = String(filter.value1);
  if (condition === 'Between')
    return el(
      'customFilters',
      { and: true },
      el('customFilter', { operator: 'greaterThanOrEqual', val: v1 }),
      el('customFilter', { operator: 'lessThanOrEqual', val: String(filter.value2 ?? '') }),
    );
  if (condition === 'NotBetween')
    return el(
      'customFilters',
      {},
      el('customFilter', { operator: 'lessThan', val: v1 }),
      el('customFilter', { operator: 'greaterThan', val: String(filter.value2 ?? '') }),
    );
  const val = condition.endsWith('BeginsWith')
    ? `${v1}*`
    : condition.endsWith('EndsWith')
      ? `*${v1}`
      : condition.endsWith('Contains')
        ? `*${v1}*`
        : v1;
  return el('customFilters', {}, el('customFilter', { operator: OPERATORS[condition], val }));
}

/** A label, value or Top 10 filter as a `<filter>`, with the autoFilter Excel checks it by. */
export function filterXml(filter: PivotFilter, id: number): string {
  const top10 = TOP10.has(filter.type);
  const caption = filter.type.startsWith('caption');
  return el(
    'filter',
    {
      fld: filter.field,
      type: filter.type,
      evalOrder: -1,
      id,
      iMeasureFld: caption ? undefined : (filter.dataField ?? 0),
      stringValue1: caption ? String(filter.value1) : undefined,
      stringValue2: caption && filter.value2 !== undefined ? String(filter.value2) : undefined,
    },
    el(
      'autoFilter',
      { ref: 'A1' },
      el(
        'filterColumn',
        { colId: 0 },
        top10
          ? el('top10', {
              top: filter.top === false ? false : undefined,
              percent: filter.type === 'percent' || undefined,
              val: filter.value1,
              filterVal: filter.value1,
            })
          : customFilters(filter),
      ),
    ),
  );
}

const FILTER_TYPES = new Set<string>([
  'count',
  'percent',
  'sum',
  ...['Equal', 'NotEqual', 'GreaterThan', 'GreaterThanOrEqual', 'LessThan']
    .concat(['LessThanOrEqual', 'Between', 'NotBetween'])
    .flatMap((c) => [`caption${c}`, `value${c}`]),
  ...['BeginsWith', 'NotBeginsWith', 'EndsWith', 'NotEndsWith', 'Contains', 'NotContains'].map(
    (c) => `caption${c}`,
  ),
]);

const asNumber = (text: string | null) => {
  const n = Number(text);
  return text === null || text.trim() === '' || !Number.isFinite(n) ? undefined : n;
};

/** A `<filter>` read back; date filters and others Sheets lacks come back undefined. */
export function readFilter(node: Element): PivotFilter | undefined {
  const type = attr(node, 'type') ?? '';
  if (!FILTER_TYPES.has(type)) return undefined;
  const filterType = type as PivotFilterType;
  const filter: PivotFilter = { field: numAttr(node, 'fld') ?? 0, type: filterType, value1: '' };
  if (type.startsWith('caption')) {
    filter.value1 = attr(node, 'stringValue1') ?? '';
    const v2 = attr(node, 'stringValue2');
    if (v2 !== null) filter.value2 = v2;
    return filter;
  }
  filter.dataField = numAttr(node, 'iMeasureFld') ?? 0;
  const column = kid(kid(node, 'autoFilter'), 'filterColumn');
  if (TOP10.has(filterType)) {
    const top10 = kid(column, 'top10');
    filter.value1 = numAttr(top10, 'val') ?? 10;
    filter.top = boolAttr(top10, 'top', true);
    return filter;
  }
  const values = Array.from(column?.getElementsByTagNameNS('*', 'customFilter') ?? []).map(
    (custom) => attr(custom, 'val'),
  );
  const v1 = attr(node, 'stringValue1') ?? values[0] ?? null;
  filter.value1 = asNumber(v1) ?? v1 ?? '';
  if (type.endsWith('Between')) {
    const v2 = attr(node, 'stringValue2') ?? values[1] ?? null;
    filter.value2 = asNumber(v2) ?? v2 ?? '';
  }
  return filter;
}
