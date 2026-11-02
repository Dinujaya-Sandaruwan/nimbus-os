import type {
  AutoFilter,
  CustomCondition,
  CustomOperator,
  DateGroup,
  DateGrouping,
  DynamicFilterType,
  FilterColumn,
  FilterCriteria,
} from '../model/filter';

import { dxfFillColor, dxfFontColor, fillDxf, fontDxf } from './dxfColor';
import { readRef, readSortState, refAttr, writeSortState } from './sortStateXml';
import { attr, boolAttr, el, kid, kids, numAttr, type Markup } from './xml';

/**
 * `<autoFilter>` as a worksheet and a table part keep it (CT_AutoFilter):
 * the range, a `<filterColumn>` for each column filtered or without a
 * button, and the sort last chosen from the drop-downs.
 */

const OPERATORS: readonly CustomOperator[] = [
  'equal',
  'notEqual',
  'greaterThan',
  'greaterThanOrEqual',
  'lessThan',
  'lessThanOrEqual',
];

const GROUPINGS: readonly DateGrouping[] = ['year', 'month', 'day', 'hour', 'minute', 'second'];

const DATE_PARTS = ['month', 'day', 'hour', 'minute', 'second'] as const;

function readDateGroup(node: Element): DateGroup | undefined {
  const grouping = attr(node, 'dateTimeGrouping') as DateGrouping | null;
  const year = numAttr(node, 'year');
  if (!grouping || !GROUPINGS.includes(grouping) || year === undefined) return undefined;
  const group: DateGroup = { grouping, year };
  for (const part of DATE_PARTS) {
    const value = numAttr(node, part);
    if (value !== undefined) group[part] = value;
  }
  return group;
}

function readCriteria(column: Element, dxfs: readonly Element[]): FilterCriteria | undefined {
  const filters = kid(column, 'filters');
  if (filters) {
    const dates = kids(filters, 'dateGroupItem').map(readDateGroup);
    return {
      kind: 'values',
      values: kids(filters, 'filter').map((filter) => attr(filter, 'val') ?? ''),
      blank: boolAttr(filters, 'blank', false),
      dates: dates.filter((group): group is DateGroup => group !== undefined),
    };
  }
  const custom = kid(column, 'customFilters');
  if (custom) {
    const conditions = kids(custom, 'customFilter').map((filter): CustomCondition => {
      const operator = attr(filter, 'operator') as CustomOperator | null;
      return {
        operator: operator && OPERATORS.includes(operator) ? operator : 'equal',
        value: attr(filter, 'val') ?? '',
      };
    });
    return { kind: 'custom', and: boolAttr(custom, 'and', false), conditions };
  }
  const top10 = kid(column, 'top10');
  if (top10) {
    const filterValue = numAttr(top10, 'filterVal');
    return {
      kind: 'top10',
      top: boolAttr(top10, 'top', true),
      percent: boolAttr(top10, 'percent', false),
      value: numAttr(top10, 'val') ?? 10,
      ...(filterValue === undefined ? {} : { filterValue }),
    };
  }
  const dynamic = kid(column, 'dynamicFilter');
  if (dynamic) {
    const type = attr(dynamic, 'type');
    if (!type || type === 'null') return undefined;
    const value = numAttr(dynamic, 'val');
    const maxValue = numAttr(dynamic, 'maxVal');
    return {
      kind: 'dynamic',
      type: type as DynamicFilterType,
      ...(value === undefined ? {} : { value }),
      ...(maxValue === undefined ? {} : { maxValue }),
    };
  }
  const color = kid(column, 'colorFilter');
  if (color) {
    const cellColor = boolAttr(color, 'cellColor', true);
    const dxfId = numAttr(color, 'dxfId');
    const dxf = dxfId === undefined ? undefined : dxfs[dxfId];
    return { kind: 'color', cellColor, color: cellColor ? dxfFillColor(dxf) : dxfFontColor(dxf) };
  }
  const icon = kid(column, 'iconFilter');
  if (icon) {
    const iconId = numAttr(icon, 'iconId');
    return {
      kind: 'icon',
      iconSet: attr(icon, 'iconSet') ?? '3Arrows',
      ...(iconId === undefined ? {} : { iconId }),
    };
  }
  return undefined;
}

/** Reads an `<autoFilter>`; `dxfs` are styles.xml's, which colour filters and sorts point into. */
export function readAutoFilter(node: Element, dxfs: readonly Element[]): AutoFilter | undefined {
  const range = readRef(attr(node, 'ref'));
  if (!range) return undefined;
  const columns: FilterColumn[] = [];
  for (const child of kids(node, 'filterColumn')) {
    const col = numAttr(child, 'colId');
    if (col === undefined || col < 0) continue;
    const column: FilterColumn = { col };
    const criteria = readCriteria(child, dxfs);
    if (criteria) column.criteria = criteria;
    if (boolAttr(child, 'hiddenButton', false) || !boolAttr(child, 'showButton', true))
      column.hiddenButton = true;
    if (column.criteria || column.hiddenButton) columns.push(column);
  }
  const filter: AutoFilter = { range, columns };
  const sort = kid(node, 'sortState');
  const state = sort && readSortState(sort, dxfs);
  if (state) filter.sort = state;
  return filter;
}

function writeCriteria(criteria: FilterCriteria, addDxf: (markup: string) => number): Markup {
  switch (criteria.kind) {
    case 'values':
      return el(
        'filters',
        { blank: criteria.blank || undefined },
        criteria.values.map((val) => el('filter', { val })),
        criteria.dates.map((group) =>
          el('dateGroupItem', {
            year: group.year,
            month: group.month,
            day: group.day,
            hour: group.hour,
            minute: group.minute,
            second: group.second,
            dateTimeGrouping: group.grouping,
          }),
        ),
      );
    case 'custom':
      return el(
        'customFilters',
        { and: criteria.and || undefined },
        criteria.conditions.map(({ operator, value }) =>
          el('customFilter', { operator: operator === 'equal' ? undefined : operator, val: value }),
        ),
      );
    case 'top10':
      return el('top10', {
        top: criteria.top ? undefined : false,
        percent: criteria.percent || undefined,
        val: criteria.value,
        filterVal: criteria.filterValue,
      });
    case 'dynamic':
      return el('dynamicFilter', {
        type: criteria.type,
        val: criteria.value,
        maxVal: criteria.maxValue,
      });
    case 'color':
      return el('colorFilter', {
        dxfId: addDxf(criteria.cellColor ? fillDxf(criteria.color) : fontDxf(criteria.color)),
        cellColor: criteria.cellColor ? undefined : false,
      });
    case 'icon':
      return el('iconFilter', { iconSet: criteria.iconSet, iconId: criteria.iconId });
  }
}

/** Writes an `<autoFilter>`, adding the dxfs its colour filters and sort need through `addDxf`. */
export function writeAutoFilter(filter: AutoFilter, addDxf: (markup: string) => number): string {
  const columns = [...filter.columns].sort((a, b) => a.col - b.col);
  return el(
    'autoFilter',
    { ref: refAttr(filter.range) },
    columns.map((column) =>
      el(
        'filterColumn',
        { colId: column.col, hiddenButton: column.hiddenButton || undefined },
        column.criteria && writeCriteria(column.criteria, addDxf),
      ),
    ),
    filter.sort && writeSortState(filter.sort, addDxf),
  );
}
