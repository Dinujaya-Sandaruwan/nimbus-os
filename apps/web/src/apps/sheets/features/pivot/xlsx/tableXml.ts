import type { DateSystem } from '../../../shared/format/dates';
import { parseA1, rangeToA1 } from '../../../shared/model/address';
import {
  createPivotField,
  createPivotTable,
  VALUES_FIELD,
  type PivotBaseItem,
  type PivotCache,
  type PivotDataField,
  type PivotFieldOptions,
  type PivotFilter,
  type PivotTable,
  type ShowValuesAs,
} from '../../../shared/model/pivot';
import { isSummaryFunction, type SummaryFunction } from '../../../shared/model/summary';
import type { CellValue } from '../../../shared/model/values';
import { attr, boolAttr, el, kid, kids, NS, numAttr, part } from '../../../shared/ooxml/xml';
import { compareItems, itemIn, itemKey, valueLabel, type PivotItem } from '../items';
import type { PivotRender } from '../render';
import { cacheItemValues } from './common';
import { filterXml, readFilter } from './filterXml';

const X14 = 'http://schemas.microsoft.com/office/spreadsheetml/2009/9/main';
const FIELD_EXT = '{2946ED86-A175-432a-8AC1-64E0C546D7DE}';
const DATA_FIELD_EXT = '{E15A36E0-9728-4e99-A89B-3F7291B0FE68}';
/** `reference field` for the Values pseudo-field, as an unsigned int. */
const DATA_REFERENCE = 4294967294;
const PREVIOUS_ITEM = 1048828;
const NEXT_ITEM = 1048829;

/** Subtotal functions as `pivotField` attributes (`sumSubtotal`) and item types (`sum`). */
const SUBTOTALS: readonly [SummaryFunction, string][] = [
  ['sum', 'sum'],
  ['count', 'countA'],
  ['average', 'avg'],
  ['max', 'max'],
  ['min', 'min'],
  ['product', 'product'],
  ['countNums', 'count'],
  ['stdDev', 'stdDev'],
  ['stdDevp', 'stdDevP'],
  ['var', 'var'],
  ['varp', 'varP'],
];

/** Show Values As choices Excel 2007's schema has; the rest go in an x14 extension. */
const CORE_SHOW_AS = new Set<ShowValuesAs>([
  'normal',
  'difference',
  'percent',
  'percentDiff',
  'runTotal',
  'percentOfRow',
  'percentOfCol',
  'percentOfTotal',
  'index',
]);
const NEEDS_BASE_FIELD = new Set<ShowValuesAs>([
  'difference',
  'percent',
  'percentDiff',
  'runTotal',
  'percentOfRunningTotal',
  'percentOfParent',
  'rankAscending',
  'rankDescending',
]);
const NEEDS_BASE_ITEM = new Set<ShowValuesAs>(['difference', 'percent', 'percentDiff']);

function fieldXml(table: PivotTable, index: number, items: CellValue[]): string {
  const options = table.fields[index] ?? createPivotField();
  const axis = table.rows.includes(index)
    ? 'axisRow'
    : table.cols.includes(index)
      ? 'axisCol'
      : table.pages.includes(index)
        ? 'axisPage'
        : undefined;
  const custom = Array.isArray(options.subtotals) ? options.subtotals : [];
  const subtotalAttrs = Object.fromEntries(
    SUBTOTALS.filter(([fn]) => custom.includes(fn)).map(([, name]) => [`${name}Subtotal`, true]),
  );
  const listItems = axis !== undefined || options.hidden.length > 0 || options.collapsed.length > 0;
  const itemList = listItems
    ? [
        ...items.map((value, x) =>
          el('item', {
            h: itemIn(options.hidden, value) || undefined,
            sd: itemIn(options.collapsed, value) ? false : undefined,
            x,
          }),
        ),
        ...(options.subtotals === 'automatic'
          ? [el('item', { t: 'default' })]
          : SUBTOTALS.filter(([fn]) => custom.includes(fn)).map(([, t]) => el('item', { t }))),
      ]
    : [];
  return el(
    'pivotField',
    {
      name: options.name,
      axis,
      dataField: table.data.some((d) => d.field === index) || undefined,
      compact: options.layout === 'compact' ? undefined : false,
      outline: options.layout === 'tabular' ? false : undefined,
      multipleItemSelectionAllowed: options.multipleItems || undefined,
      showAll: options.showEmpty ? undefined : false,
      insertBlankRow: options.blankRow || undefined,
      sortType: options.sort === 'manual' ? undefined : options.sort,
      subtotalTop: options.subtotalTop ? undefined : false,
      defaultSubtotal: options.subtotals === 'automatic' ? undefined : false,
      ...subtotalAttrs,
    },
    listItems && el('items', { count: itemList.length }, itemList),
    options.sortBy !== undefined &&
      el(
        'autoSortScope',
        {},
        el(
          'pivotArea',
          { dataOnly: false, outline: false, fieldPosition: 0 },
          el(
            'references',
            { count: 1 },
            el(
              'reference',
              { field: DATA_REFERENCE, count: 1, selected: false },
              el('x', { v: options.sortBy }),
            ),
          ),
        ),
      ),
    options.repeatLabels &&
      el(
        'extLst',
        {},
        el(
          'ext',
          { uri: FIELD_EXT, 'xmlns:x14': X14 },
          el('x14:pivotField', { fillDownLabels: true }),
        ),
      ),
  );
}

function baseItemIndex(cache: PivotCache, data: PivotDataField, system: DateSystem): number {
  const base = data.baseItem;
  if (!base || data.baseField === undefined) return 0;
  if (base.type === 'previous') return PREVIOUS_ITEM;
  if (base.type === 'next') return NEXT_ITEM;
  const key = itemKey(base.value);
  const index = cacheItemValues(cache, data.baseField, system).findIndex(
    (value) => itemKey(value) === key,
  );
  return Math.max(index, 0);
}

function dataFieldXml(
  cache: PivotCache,
  data: PivotDataField,
  system: DateSystem,
  numFmtId: (code: string) => number,
): string {
  const core = CORE_SHOW_AS.has(data.showAs);
  return el(
    'dataField',
    {
      name: data.name,
      fld: data.field,
      subtotal: data.fn === 'sum' ? undefined : data.fn,
      showDataAs: core && data.showAs !== 'normal' ? data.showAs : undefined,
      baseField: data.baseField ?? 0,
      baseItem: baseItemIndex(cache, data, system),
      numFmtId: data.numFmt ? numFmtId(data.numFmt) : undefined,
    },
    !core &&
      el(
        'extLst',
        {},
        el(
          'ext',
          { uri: DATA_FIELD_EXT, 'xmlns:x14': X14 },
          el('x14:dataField', { pivotShowAs: data.showAs }),
        ),
      ),
  );
}

/** How many filter fields go down and across, after Report filter fields per column. */
function pageCounts(table: PivotTable): { rows: number; cols: number } | undefined {
  const n = table.pages.length;
  if (!n) return undefined;
  const wrap = table.options.pageWrap > 0 ? Math.min(table.options.pageWrap, n) : n;
  const across = Math.ceil(n / wrap);
  return table.options.pageOverThenDown
    ? { rows: across, cols: wrap }
    : { rows: wrap, cols: across };
}

const fieldsXml = (name: string, fields: number[]) =>
  fields.length > 0 &&
  el(
    name,
    { count: fields.length },
    fields.map((x) => el('field', { x })),
  );

/** A PivotTable's `pivotTableDefinition` part, without the row and column items Excel lays out. */
export function tableDefinitionXml(
  cache: PivotCache,
  table: PivotTable,
  render: PivotRender,
  system: DateSystem,
  numFmtId: (code: string) => number,
): string {
  const { options, style } = table;
  const first = table.rows.find((f) => f >= 0) ?? table.cols.find((f) => f >= 0);
  const layout = first === undefined ? 'compact' : (table.fields[first]?.layout ?? 'compact');
  const pages = pageCounts(table);
  const dataOnRows = table.rows.includes(VALUES_FIELD);
  const items = cache.fields.map((_, i) => cacheItemValues(cache, i, system));
  const pageItem = (field: number) => {
    const opts = table.fields[field];
    if (!opts || opts.multipleItems || opts.pageItem === undefined) return undefined;
    const key = itemKey(opts.pageItem);
    const index = items[field]?.findIndex((value) => itemKey(value) === key) ?? -1;
    return index < 0 ? undefined : index;
  };
  return part(
    el(
      'pivotTableDefinition',
      {
        xmlns: NS.main,
        name: table.name,
        cacheId: table.cacheId,
        applyNumberFormats: false,
        applyBorderFormats: false,
        applyFontFormats: false,
        applyPatternFormats: false,
        applyAlignmentFormats: false,
        applyWidthHeightFormats: true,
        dataCaption: options.dataCaption,
        grandTotalCaption:
          options.grandTotalCaption === 'Grand Total' ? undefined : options.grandTotalCaption,
        showError: options.errorText !== undefined || undefined,
        errorCaption: options.errorText,
        showMissing: options.emptyText !== undefined || undefined,
        missingCaption: options.emptyText,
        updatedVersion: 6,
        minRefreshableVersion: 3,
        showDrill: options.showDrill ? undefined : false,
        useAutoFormatting: options.autoFit || undefined,
        itemPrintTitles: true,
        createdVersion: 6,
        indent: options.indent,
        mergeItem: options.mergeLabels || undefined,
        showHeaders: options.showHeaders ? undefined : false,
        preserveFormatting: options.preserveFormatting ? undefined : false,
        pageOverThenDown: options.pageOverThenDown || undefined,
        pageWrap: options.pageWrap || undefined,
        multipleFieldFilters: options.multipleFilters,
        rowGrandTotals: table.rowGrandTotals ? undefined : false,
        colGrandTotals: table.colGrandTotals ? undefined : false,
        dataOnRows: dataOnRows || undefined,
        dataPosition: dataOnRows ? table.rows.indexOf(VALUES_FIELD) : undefined,
        outline: layout === 'tabular' ? undefined : true,
        outlineData: layout === 'tabular' ? undefined : true,
        compact: layout === 'compact' ? undefined : false,
        compactData: layout === 'compact' ? undefined : false,
        rowHeaderCaption: options.rowHeaderCaption,
        colHeaderCaption: options.colHeaderCaption,
      },
      el('location', {
        ref: rangeToA1(render.range),
        firstHeaderRow: render.headerRows > 0 ? 1 : 0,
        firstDataRow: render.headerRows,
        firstDataCol: render.labelCols,
        rowPageCount: pages?.rows,
        colPageCount: pages?.cols,
      }),
      el(
        'pivotFields',
        { count: cache.fields.length },
        cache.fields.map((_, i) => fieldXml(table, i, items[i] ?? [])),
      ),
      fieldsXml('rowFields', table.rows),
      fieldsXml('colFields', table.cols),
      table.pages.length > 0 &&
        el(
          'pageFields',
          { count: table.pages.length },
          table.pages.map((fld) => el('pageField', { fld, item: pageItem(fld), hier: -1 })),
        ),
      table.data.length > 0 &&
        el(
          'dataFields',
          { count: table.data.length },
          table.data.map((d) => dataFieldXml(cache, d, system, numFmtId)),
        ),
      el('pivotTableStyleInfo', {
        name: style.name || undefined,
        showRowHeaders: style.rowHeaders,
        showColHeaders: style.colHeaders,
        showRowStripes: style.rowStripes,
        showColStripes: style.colStripes,
        showLastColumn: style.lastColumn,
      }),
      table.filters.length > 0 &&
        el(
          'filters',
          { count: table.filters.length },
          table.filters.map((filter, i) => filterXml(filter, i + 1)),
        ),
    ),
  );
}

// ---- Reading ----

const fieldList = (node: Element | undefined) =>
  kids(node, 'field').map((field) => numAttr(field, 'x') ?? 0);

function extOf(node: Element, uri: string, name: string): Element | undefined {
  const ext = kids(kid(node, 'extLst'), 'ext').find(
    (e) => attr(e, 'uri')?.toUpperCase() === uri.toUpperCase(),
  );
  return kid(ext, name);
}

/** Whether items are listed as Sort A to Z would put them. */
function inAscendingOrder(
  cache: PivotCache,
  field: number,
  values: CellValue[],
  order: number[],
  system: DateSystem,
): boolean {
  const grouped = !!cache.fields[field]?.group;
  const numFmt = cache.fields[field]?.numFmt;
  const item = (x: number): PivotItem => {
    const value = values[x] ?? null;
    return {
      value,
      label: valueLabel(value, numFmt, system),
      sort: grouped ? x : value,
      blank: value === null,
    };
  };
  for (let i = 1; i < order.length; i++)
    if (compareItems(item(order[i - 1] ?? 0), item(order[i] ?? 0)) > 0) return false;
  return true;
}

function readField(
  cache: PivotCache,
  node: Element,
  index: number,
  system: DateSystem,
  layout: PivotFieldOptions['layout'],
): PivotFieldOptions {
  const options = createPivotField(layout);
  const name = attr(node, 'name');
  if (name !== null) options.name = name;
  const compact = boolAttr(node, 'compact', true);
  const outline = boolAttr(node, 'outline', true);
  options.layout = compact ? 'compact' : outline ? 'outline' : 'tabular';
  const custom = SUBTOTALS.filter(([, n]) => boolAttr(node, `${n}Subtotal`, false)).map(
    ([fn]) => fn,
  );
  options.subtotals = boolAttr(node, 'defaultSubtotal', true)
    ? 'automatic'
    : custom.length
      ? custom
      : 'none';
  options.subtotalTop = boolAttr(node, 'subtotalTop', true);
  options.blankRow = boolAttr(node, 'insertBlankRow', false);
  options.showEmpty = boolAttr(node, 'showAll', true);
  options.multipleItems = boolAttr(node, 'multipleItemSelectionAllowed', false);
  options.repeatLabels = boolAttr(extOf(node, FIELD_EXT, 'pivotField'), 'fillDownLabels', false);
  const values = cacheItemValues(cache, index, system);
  const listed = kids(kid(node, 'items'), 'item').filter((item) => attr(item, 't') === null);
  const order: number[] = [];
  for (const item of listed) {
    const x = numAttr(item, 'x');
    if (x === undefined) continue;
    order.push(x);
    const value = values[x] ?? null;
    if (boolAttr(item, 'h', false)) options.hidden.push(value);
    if (!boolAttr(item, 'sd', true)) options.collapsed.push(value);
  }
  const sortType = attr(node, 'sortType');
  options.sort =
    sortType === 'ascending' || sortType === 'descending'
      ? sortType
      : inAscendingOrder(cache, index, values, order, system)
        ? 'ascending'
        : 'manual';
  const reference = kid(
    kid(kid(kid(node, 'autoSortScope'), 'pivotArea'), 'references'),
    'reference',
  );
  const sortBy = numAttr(kid(reference, 'x'), 'v');
  if (sortBy !== undefined && numAttr(reference, 'field') === DATA_REFERENCE)
    options.sortBy = sortBy;
  return options;
}

function readDataField(
  cache: PivotCache,
  node: Element,
  system: DateSystem,
  numFmtCode: (id: number) => string | undefined,
): PivotDataField {
  const field = numAttr(node, 'fld') ?? 0;
  const subtotal = attr(node, 'subtotal');
  const x14 = attr(extOf(node, DATA_FIELD_EXT, 'dataField'), 'pivotShowAs');
  const showAs = (x14 ?? attr(node, 'showDataAs') ?? 'normal') as ShowValuesAs;
  const data: PivotDataField = {
    field,
    name: attr(node, 'name') ?? cache.fields[field]?.name ?? '',
    fn: isSummaryFunction(subtotal) ? subtotal : 'sum',
    showAs,
  };
  if (NEEDS_BASE_FIELD.has(showAs)) data.baseField = numAttr(node, 'baseField') ?? 0;
  if (NEEDS_BASE_ITEM.has(showAs) && data.baseField !== undefined) {
    const x = numAttr(node, 'baseItem') ?? 0;
    let item: PivotBaseItem;
    if (x === PREVIOUS_ITEM) item = { type: 'previous' };
    else if (x === NEXT_ITEM) item = { type: 'next' };
    else item = { type: 'item', value: cacheItemValues(cache, data.baseField, system)[x] ?? null };
    data.baseItem = item;
  }
  const numFmtId = numAttr(node, 'numFmtId');
  const code = numFmtId === undefined ? undefined : numFmtCode(numFmtId);
  if (code) data.numFmt = code;
  return data;
}

/** A PivotTable read back from its `pivotTableDefinition`, over its cache. */
export function readTable(
  cache: PivotCache,
  root: Element,
  system: DateSystem,
  numFmtCode: (id: number) => string | undefined,
): PivotTable {
  const ref = parseA1(attr(kid(root, 'location'), 'ref') ?? '');
  const location = ref ? { row: ref.top, col: ref.left } : { row: 0, col: 0 };
  const table = createPivotTable(
    attr(root, 'name') ?? 'PivotTable1',
    numAttr(root, 'cacheId') ?? cache.id,
    location,
    cache.fields.length,
  );
  const layout = !boolAttr(root, 'compact', true)
    ? boolAttr(root, 'outline', false)
      ? 'outline'
      : 'tabular'
    : 'compact';
  const fieldNodes = kids(kid(root, 'pivotFields'), 'pivotField');
  table.fields = cache.fields.map((_, i) => {
    const node = fieldNodes[i];
    return node ? readField(cache, node, i, system, layout) : createPivotField(layout);
  });
  table.rows = fieldList(kid(root, 'rowFields'));
  table.cols = fieldList(kid(root, 'colFields'));
  const pageNodes = kids(kid(root, 'pageFields'), 'pageField');
  table.pages = pageNodes.map((node) => numAttr(node, 'fld') ?? 0);
  pageNodes.forEach((node) => {
    const fld = numAttr(node, 'fld') ?? 0;
    const item = numAttr(node, 'item');
    const options = table.fields[fld];
    if (options && item !== undefined && !options.multipleItems)
      options.pageItem = cacheItemValues(cache, fld, system)[item] ?? null;
  });
  table.data = kids(kid(root, 'dataFields'), 'dataField').map((node) =>
    readDataField(cache, node, system, numFmtCode),
  );
  table.filters = kids(kid(root, 'filters'), 'filter')
    .map(readFilter)
    .filter((f): f is PivotFilter => f !== undefined);
  table.rowGrandTotals = boolAttr(root, 'rowGrandTotals', true);
  table.colGrandTotals = boolAttr(root, 'colGrandTotals', true);
  const o = table.options;
  o.dataCaption = attr(root, 'dataCaption') ?? o.dataCaption;
  o.grandTotalCaption = attr(root, 'grandTotalCaption') ?? o.grandTotalCaption;
  o.rowHeaderCaption = attr(root, 'rowHeaderCaption') ?? o.rowHeaderCaption;
  o.colHeaderCaption = attr(root, 'colHeaderCaption') ?? o.colHeaderCaption;
  if (boolAttr(root, 'showError', false)) o.errorText = attr(root, 'errorCaption') ?? '';
  const missing = attr(root, 'missingCaption');
  if (boolAttr(root, 'showMissing', true) && missing !== null) o.emptyText = missing;
  o.indent = numAttr(root, 'indent') ?? 1;
  o.showDrill = boolAttr(root, 'showDrill', true);
  o.showHeaders = boolAttr(root, 'showHeaders', true);
  o.mergeLabels = boolAttr(root, 'mergeItem', false);
  o.autoFit = boolAttr(root, 'useAutoFormatting', false);
  o.preserveFormatting = boolAttr(root, 'preserveFormatting', true);
  o.multipleFilters = boolAttr(root, 'multipleFieldFilters', true);
  o.pageOverThenDown = boolAttr(root, 'pageOverThenDown', false);
  o.pageWrap = numAttr(root, 'pageWrap') ?? 0;
  const info = kid(root, 'pivotTableStyleInfo');
  table.style = {
    name: attr(info, 'name') ?? '',
    rowHeaders: boolAttr(info, 'showRowHeaders', false),
    colHeaders: boolAttr(info, 'showColHeaders', false),
    rowStripes: boolAttr(info, 'showRowStripes', false),
    colStripes: boolAttr(info, 'showColStripes', false),
    lastColumn: boolAttr(info, 'showLastColumn', false),
  };
  return table;
}
