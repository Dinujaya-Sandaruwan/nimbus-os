import type { DateSystem } from '../../shared/format/dates';
import {
  VALUES_FIELD,
  type PivotCache,
  type PivotLayout,
  type PivotTable,
} from '../../shared/model/pivot';
import { summaryLabel, type SummaryFunction } from '../../shared/model/summary';
import { isCellError, type CellValue } from '../../shared/model/values';
import { aggregate, type PivotData } from './aggregate';
import { axisFields, buildAxis, type AxisNode } from './axis';
import { itemIn } from './items';
import type {
  PivotCell,
  PivotColumnInfo,
  PivotLineInfo,
  PivotPathItem,
  PivotRender,
} from './render';
import { showValue, showsPercent } from './showAs';

/** A label placed on a row line or column slot. */
interface Label {
  /** The label column (rows) or header row (columns), from the table's edge. */
  at: number;
  value: CellValue;
  numFmt?: string;
  indent?: number;
  button?: 'collapse' | 'expand';
  field?: number;
  item?: CellValue;
  total?: 'sub' | 'grand';
}

/** A body row, or a column of values. */
interface Line {
  kind: 'header' | 'item' | 'subtotal' | 'grand' | 'blank';
  node: AxisNode;
  data?: number;
  fn?: SummaryFunction;
  values: boolean;
  labels: Label[];
  level: number;
}

interface Axis {
  fields: number[];
  root: AxisNode;
  /** Whether the Values pseudo-field sits below a level (−1 for above all). */
  valuesBelow(level: number): boolean;
}

function axisOf(pd: PivotData, which: 'rows' | 'cols'): Axis {
  const fields = axisFields(pd, which);
  const at = fields.indexOf(VALUES_FIELD);
  return { fields, root: buildAxis(pd, which), valuesBelow: (level) => at > level };
}

/** The value field's name, or the field's (custom) name. */
function fieldName(pd: PivotData, field: number): string {
  if (field === VALUES_FIELD) return pd.table.options.dataCaption;
  return pd.table.fields[field]?.name ?? pd.cache.fields[field]?.name ?? '';
}

/** A node's label cell value: dates and numbers stay numbers in the field's format; groups are text. */
function nodeLabel(
  pd: PivotData,
  node: AxisNode,
): Pick<Label, 'value' | 'numFmt' | 'item' | 'field'> {
  if (node.field === VALUES_FIELD) {
    const name = pd.table.data[node.item]?.name ?? '';
    return { value: name, field: VALUES_FIELD, item: name };
  }
  const item = pd.items(node.field).items[node.item];
  const grouped = !!pd.cache.fields[node.field]?.group;
  if (!item) return { value: null, field: node.field };
  const raw = !grouped && !item.blank && typeof item.value === 'number';
  const numFmt = raw ? pd.cache.fields[node.field]?.numFmt : undefined;
  return {
    value: raw ? item.value : item.label,
    ...(numFmt ? { numFmt } : {}),
    field: node.field,
    item: item.value,
  };
}

function labelText(pd: PivotData, node: AxisNode): string {
  if (node.field === VALUES_FIELD) return pd.table.data[node.item]?.name ?? '';
  return pd.items(node.field).items[node.item]?.label ?? '';
}

/** The functions a field subtotals by: none, its value field's own (automatic), or custom ones. */
function subtotalFns(pd: PivotData, field: number): SummaryFunction[] | 'automatic' | undefined {
  if (field === VALUES_FIELD) return undefined;
  const subtotals = pd.table.fields[field]?.subtotals ?? 'automatic';
  if (subtotals === 'none') return undefined;
  if (subtotals === 'automatic') return 'automatic';
  return subtotals.length ? subtotals : undefined;
}

/** The labels and data of a node's subtotals: "East Total", "East Sum of Sales" or "East Count". */
function subtotalEntries(
  pd: PivotData,
  axis: Axis,
  node: AxisNode,
): { text: string; data?: number; fn?: SummaryFunction }[] {
  const fns = subtotalFns(pd, node.field);
  if (!fns) return [];
  const label = labelText(pd, node);
  const below = axis.valuesBelow(node.level);
  const data = pd.table.data;
  if (fns === 'automatic')
    return below
      ? data.map((d, i) => ({ text: `${label} ${d.name}`, data: i }))
      : [{ text: `${label} Total` }];
  return fns.flatMap((fn) =>
    below
      ? data.map((_, i) => ({ text: `${label} ${summaryLabel(fn)}`, data: i, fn }))
      : [{ text: `${label} ${summaryLabel(fn)}`, fn }],
  );
}

function grandEntries(pd: PivotData, axis: Axis): { text: string; data?: number }[] {
  const caption = pd.table.options.grandTotalCaption;
  return axis.valuesBelow(-1)
    ? pd.table.data.map((d, i) => ({ text: `Total ${d.name}`, data: i }))
    : [{ text: caption }];
}

const isLeaf = (axis: Axis, node: AxisNode) =>
  node.level === axis.fields.length - 1 || node.collapsed || !node.children.length;

function button(pd: PivotData, axis: Axis, node: AxisNode): Label['button'] {
  if (!pd.table.options.showDrill || node.field === VALUES_FIELD) return undefined;
  if (node.level === axis.fields.length - 1) return undefined;
  return node.collapsed ? 'expand' : 'collapse';
}

/** The columns of values, left to right, with their header labels by header row. */
function columnSlots(pd: PivotData, axis: Axis): Line[] {
  const slots: Line[] = [];
  const labelled = new Set<AxisNode>();
  const single = pd.table.data.length === 1 ? 0 : undefined;
  const leaf = (node: AxisNode) => {
    const labels: Label[] = [];
    for (let n: AxisNode | undefined = node; n && n.level >= 0; n = n.parent) {
      if (labelled.has(n)) break;
      labelled.add(n);
      labels.push({ at: n.level, ...nodeLabel(pd, n), button: button(pd, axis, n) });
    }
    slots.push({
      kind: 'item',
      node,
      data: node.data ?? single,
      values: true,
      labels,
      level: node.level,
    });
  };
  const emit = (node: AxisNode) => {
    if (isLeaf(axis, node)) {
      leaf(node);
      return;
    }
    for (const child of node.children) emit(child);
    for (const entry of subtotalEntries(pd, axis, node))
      slots.push({
        kind: 'subtotal',
        node,
        data: entry.data ?? node.data ?? single,
        fn: entry.fn,
        values: true,
        labels: [{ at: node.level, value: entry.text, total: 'sub' }],
        level: node.level,
      });
  };
  const realCols = pd.colFields.length > 0;
  if (!axis.fields.length) {
    if (pd.table.data.length)
      slots.push({
        kind: 'item',
        node: axis.root,
        data: single,
        values: true,
        labels: single === undefined ? [] : [{ at: 0, value: pd.table.data[0]?.name ?? '' }],
        level: -1,
      });
    return slots;
  }
  for (const child of axis.root.children) emit(child);
  if (realCols && pd.table.rowGrandTotals)
    for (const entry of grandEntries(pd, axis))
      slots.push({
        kind: 'grand',
        node: axis.root,
        data: entry.data ?? single,
        values: true,
        labels: [{ at: 0, value: entry.text, total: 'grand' }],
        level: -1,
      });
  return slots;
}

/** The layout form of a row level; the Values pseudo-field takes its neighbour's. */
function formsOf(pd: PivotData, fields: readonly number[]): PivotLayout[] {
  const real = (i: number) => pd.table.fields[fields[i] ?? -1]?.layout;
  return fields.map((field, i) =>
    field === VALUES_FIELD ? (real(i - 1) ?? real(i + 1) ?? 'compact') : (real(i) ?? 'compact'),
  );
}

/** The body rows, top to bottom, with their row labels by label column. */
function rowLines(pd: PivotData, axis: Axis, colOf: number[], forms: PivotLayout[]): Line[] {
  const lines: Line[] = [];
  const { table } = pd;
  const indentOf = colOf.map(
    (col, i) => colOf.slice(0, i).filter((other) => other === col).length * table.options.indent,
  );
  let pending: Label[] = [];
  const labelFor = (node: AxisNode): Label => ({
    at: colOf[node.level] ?? 0,
    ...nodeLabel(pd, node),
    ...(forms[node.level] === 'compact' && indentOf[node.level]
      ? { indent: indentOf[node.level] }
      : {}),
    button: button(pd, axis, node),
  });
  // Outline and tabular fields with Repeat All Item Labels fill their column on every row.
  const repeats = (node: AxisNode, placed: readonly Label[]): Label[] => {
    const out: Label[] = [];
    for (let n = node.parent; n && n.level >= 0; n = n.parent) {
      const options = table.fields[n.field];
      if (!options?.repeatLabels || forms[n.level] === 'compact') continue;
      const label = labelFor(n);
      if (!placed.some((p) => p.at === label.at)) out.push({ ...label, button: undefined });
    }
    return out;
  };
  const take = (own: Label, node: AxisNode) => {
    const labels = [...pending, own];
    pending = [];
    return [...labels, ...repeats(node, labels)];
  };
  const realAncestor = (node: AxisNode) => {
    let n = node.parent;
    while (n && n.level >= 0 && n.field === VALUES_FIELD) n = n.parent;
    return n && n.level >= 0 ? n : undefined;
  };

  const emit = (node: AxisNode) => {
    const own = labelFor(node);
    if (isLeaf(axis, node)) {
      lines.push({
        kind: 'item',
        node,
        data: node.data,
        values: true,
        labels: take(own, node),
        level: node.level,
      });
      return;
    }
    const form = forms[node.level] ?? 'compact';
    const options = node.field === VALUES_FIELD ? undefined : table.fields[node.field];
    const subtotals = subtotalFns(pd, node.field);
    let top = false;
    if (form !== 'tabular') {
      if (node.field === VALUES_FIELD) {
        const parent = realAncestor(node);
        const parentOptions = parent && table.fields[parent.field];
        top =
          !!parentOptions &&
          parentOptions.subtotalTop &&
          parentOptions.subtotals === 'automatic' &&
          forms[parent.level] !== 'tabular';
      } else
        top = subtotals === 'automatic' && !!options?.subtotalTop && !axis.valuesBelow(node.level);
      lines.push({
        kind: 'header',
        node,
        data: node.data,
        values: top,
        labels: take(own, node),
        level: node.level,
      });
    } else pending.push(own);
    for (const child of node.children) emit(child);
    if (!top)
      for (const entry of subtotalEntries(pd, axis, node))
        lines.push({
          kind: 'subtotal',
          node,
          data: entry.data ?? node.data,
          fn: entry.fn,
          values: true,
          labels: [
            {
              at: colOf[node.level] ?? 0,
              value: entry.text,
              ...(form === 'compact' && indentOf[node.level]
                ? { indent: indentOf[node.level] }
                : {}),
              total: 'sub',
            },
          ],
          level: node.level,
        });
    if (options?.blankRow)
      lines.push({ kind: 'blank', node, values: false, labels: [], level: node.level });
  };

  if (!axis.fields.length) {
    lines.push({ kind: 'item', node: axis.root, values: true, labels: [], level: -1 });
    return lines;
  }
  for (const child of axis.root.children) emit(child);
  if (pd.rowFields.length && table.colGrandTotals)
    for (const entry of grandEntries(pd, axis))
      lines.push({
        kind: 'grand',
        node: axis.root,
        data: entry.data,
        values: true,
        labels: [{ at: 0, value: entry.text, total: 'grand' }],
        level: -1,
      });
  return lines;
}

function pathItems(
  pd: PivotData,
  fields: readonly number[],
  path: readonly number[],
): PivotPathItem[] {
  return path.map((item, i) => {
    const field = fields[i] ?? 0;
    return { field, value: pd.items(field).items[item]?.value ?? null };
  });
}

/** The text a filter field shows: "(All)", its item, or "(Multiple Items)". */
export function pageText(pd: PivotData, field: number): CellValue {
  const options = pd.table.fields[field];
  const { items } = pd.items(field);
  if (!options) return '(All)';
  if (!options.multipleItems && options.pageItem !== undefined) {
    const found = items.find((item) => itemIn([options.pageItem ?? null], item.value));
    return found ? found.label : '(All)';
  }
  if (!options.hidden.length) return '(All)';
  const shown = items.filter((item) => !itemIn(options.hidden, item.value));
  return shown.length === 1 ? (shown[0]?.label ?? '') : '(Multiple Items)';
}

export interface ComputeOptions {
  dateSystem?: DateSystem;
}

/**
 * Works out what a PivotTable shows, cell by cell, exactly as Excel lays it
 * out: filter fields above, then the header rows with "Row Labels" and
 * "Column Labels" (or the fields' names in outline and tabular form), the
 * row items in compact, outline or tabular form with their subtotals at the
 * top or bottom, the values, and the grand totals.
 */
export function computePivot(
  cache: PivotCache,
  table: PivotTable,
  options: ComputeOptions = {},
): PivotRender {
  const pd = aggregate(cache, table, options.dateSystem ?? 1900);
  const rows = axisOf(pd, 'rows');
  const cols = axisOf(pd, 'cols');
  const cells: PivotCell[] = [];

  // Filter fields, down then over (or over then down), wrapping as set.
  const pages = table.pages;
  const wrap = table.options.pageWrap > 0 ? table.options.pageWrap : pages.length;
  const across = table.options.pageOverThenDown;
  const pageRows = !pages.length
    ? 0
    : across
      ? Math.ceil(pages.length / Math.max(1, wrap))
      : Math.min(pages.length, wrap);
  const top = Math.max(table.location.row, pages.length ? pageRows + 1 : 0);
  const location = { row: top, col: table.location.col };
  const pageTop = top - pageRows - 1;
  let pageRight = location.col;
  pages.forEach((field, k) => {
    const row = pageTop + (across ? Math.floor(k / Math.max(1, wrap)) : k % Math.max(1, wrap));
    const col =
      location.col + 3 * (across ? k % Math.max(1, wrap) : Math.floor(k / Math.max(1, wrap)));
    pageRight = Math.max(pageRight, col + 1);
    cells.push({ row, col, value: fieldName(pd, field), kind: 'pageField', field });
    cells.push({
      row,
      col: col + 1,
      value: pageText(pd, field),
      kind: 'pageItem',
      field,
      dropdown: { axis: 'pages', field },
    });
  });

  const empty = !table.rows.length && !table.cols.length && !table.data.length;
  if (empty)
    return {
      location,
      range: { top, left: location.col, bottom: top + 17, right: location.col + 2 },
      ...(pages.length
        ? {
            pageRange: {
              top: pageTop,
              left: location.col,
              bottom: pageTop + pageRows - 1,
              right: pageRight,
            },
          }
        : {}),
      headerRows: 0,
      labelCols: 0,
      cells,
      lines: [],
      columns: [],
      empty: true,
    };

  const forms = formsOf(pd, rows.fields);
  const colOf: number[] = [];
  rows.fields.forEach((_, i) => {
    colOf.push(i === 0 ? 0 : (colOf[i - 1] ?? 0) + (forms[i - 1] === 'compact' ? 0 : 1));
  });
  const labelCols = rows.fields.length
    ? (colOf[colOf.length - 1] ?? 0) + 1
    : pd.colFields.length
      ? 1
      : 0;
  const onlyValues = cols.fields.length === 1 && cols.fields[0] === VALUES_FIELD;
  const headerRows = !cols.fields.length || onlyValues ? 1 : 1 + cols.fields.length;
  const colLevelRow = cols.fields.length ? headerRows - cols.fields.length : 0;
  const tableForm: PivotLayout = rows.fields.length
    ? (forms[0] ?? 'compact')
    : (table.fields[pd.colFields[0] ?? -1]?.layout ?? 'compact');
  const showHeaders = table.options.showHeaders;

  const slots = columnSlots(pd, cols);
  const lines = rowLines(pd, rows, colOf, forms);
  const left = location.col;
  const firstDataCol = left + labelCols;

  // Captions: the corner, "Column Labels" (or field names), "Row Labels" (or field names).
  const captionRow = top + headerRows - 1;
  if (headerRows > 1) {
    if (table.data.length === 1 && labelCols)
      cells.push({
        row: top,
        col: left,
        value: table.data[0]?.name ?? '',
        kind: 'caption',
        field: VALUES_FIELD,
      });
    if (showHeaders) {
      if (tableForm === 'compact')
        cells.push({
          row: top,
          col: firstDataCol,
          value: table.options.colHeaderCaption,
          kind: 'caption',
          dropdown: { axis: 'cols', field: pd.colFields[0] ?? VALUES_FIELD },
        });
      else
        cols.fields.forEach((field, k) =>
          cells.push({
            row: top,
            col: firstDataCol + k,
            value: fieldName(pd, field),
            kind: 'caption',
            field,
            ...(field === VALUES_FIELD ? {} : { dropdown: { axis: 'cols' as const, field } }),
          }),
        );
    }
  }
  if (showHeaders && rows.fields.length) {
    const done = new Set<number>();
    rows.fields.forEach((field, i) => {
      const col = colOf[i] ?? 0;
      if (done.has(col)) return;
      done.add(col);
      const useRowLabels = forms[i] === 'compact';
      cells.push({
        row: captionRow,
        col: left + col,
        value: useRowLabels ? table.options.rowHeaderCaption : fieldName(pd, field),
        kind: 'caption',
        field,
        ...(field === VALUES_FIELD && !useRowLabels
          ? {}
          : {
              dropdown: {
                axis: 'rows' as const,
                field: useRowLabels ? (pd.rowFields[0] ?? field) : field,
              },
            }),
      });
    });
  }

  // Column item labels.
  const columns: PivotColumnInfo[] = [];
  for (let c = 0; c < labelCols; c++) columns.push({ col: left + c, kind: 'label', level: c });
  slots.forEach((slot, s) => {
    const col = firstDataCol + s;
    columns.push({
      col,
      kind: slot.kind === 'header' || slot.kind === 'blank' ? 'item' : slot.kind,
      level: slot.level,
    });
    for (const label of slot.labels)
      cells.push({
        row: top + colLevelRow + label.at,
        col,
        value: label.value,
        kind: 'colLabel',
        ...(label.numFmt ? { numFmt: label.numFmt } : {}),
        ...(label.button ? { button: label.button } : {}),
        ...(label.field !== undefined ? { field: label.field, item: label.item } : {}),
        ...(label.total ? { total: label.total } : {}),
      });
  });

  // Rows: labels, then values.
  const info: PivotLineInfo[] = [];
  const { errorText, emptyText } = table.options;
  lines.forEach((line, l) => {
    const row = top + headerRows + l;
    info.push({ row, kind: line.kind, level: line.level });
    for (const label of line.labels)
      cells.push({
        row,
        col: left + label.at,
        value: label.value,
        kind: 'rowLabel',
        ...(label.numFmt ? { numFmt: label.numFmt } : {}),
        ...(label.indent ? { indent: label.indent } : {}),
        ...(label.button ? { button: label.button } : {}),
        ...(label.field !== undefined ? { field: label.field, item: label.item } : {}),
        ...(label.total ? { total: label.total } : {}),
      });
    if (!line.values) return;
    const rowPath = pathItems(pd, pd.rowFields, line.node.path);
    const rowTotal = totalOf(line);
    slots.forEach((slot, s) => {
      const data = line.data ?? slot.data;
      if (data === undefined) return;
      const field = table.data[data];
      if (!field) return;
      const fn = line.fn ?? slot.fn;
      let value = showValue(pd, line.node, slot.node, data, fn);
      if (value === null && emptyText !== undefined) value = emptyText;
      else if (isCellError(value) && errorText !== undefined) value = errorText;
      const numFmt = field.numFmt ?? (showsPercent(field.showAs) ? '0.00%' : undefined);
      const colTotal = totalOf(slot);
      cells.push({
        row,
        col: firstDataCol + s,
        value,
        kind: 'value',
        ...(numFmt ? { numFmt } : {}),
        rowPath,
        colPath: pathItems(pd, pd.colFields, slot.node.path),
        data,
        ...(fn ? { fn } : {}),
        ...(rowTotal ? { rowTotal } : {}),
        ...(colTotal ? { colTotal } : {}),
      });
    });
  });

  const right = Math.max(left, firstDataCol + slots.length - 1, left + labelCols - 1);
  const bottom = top + headerRows + lines.length - 1;
  return {
    location,
    range: { top, left, bottom: Math.max(top, bottom), right },
    ...(pages.length
      ? {
          pageRange: {
            top: pageTop,
            left,
            bottom: pageTop + pageRows - 1,
            right: pageRight,
          },
        }
      : {}),
    headerRows,
    labelCols,
    cells,
    lines: info,
    columns,
    empty: false,
  };
}

function totalOf(line: Line): 'sub' | 'grand' | undefined {
  if (line.kind === 'grand') return 'grand';
  if (line.kind === 'subtotal' || line.kind === 'header') return 'sub';
  if (line.node.collapsed) return 'sub';
  return undefined;
}
