import { VALUES_FIELD } from '../../shared/model/pivot';
import type { PivotData } from './aggregate';
import { compareItems, itemIn } from './items';

/** An item on the rows or columns, with the items nested under it. */
export interface AxisNode {
  /** Its place in the area's field list; -1 for the root (the grand total). */
  level: number;
  /** The cache field, VALUES_FIELD for a value field's item, or -1 for the root. */
  field: number;
  /** The item's index among its field's items, or the value field's index. */
  item: number;
  /** Item indices of the real fields from the root down to this node. */
  path: number[];
  /** The value field its cells show, when it or an ancestor is a Values item. */
  data?: number;
  children: AxisNode[];
  /** Collapsed with its − button: it shows totals, not its children. */
  collapsed: boolean;
  parent?: AxisNode;
}

/** The fields an area lays out: the Values pseudo-field only counts with two or more value fields. */
export function axisFields(pd: PivotData, axis: 'rows' | 'cols'): number[] {
  const fields = axis === 'rows' ? pd.table.rows : pd.table.cols;
  return pd.table.data.length > 1 ? fields : fields.filter((field) => field !== VALUES_FIELD);
}

/**
 * The tree of an area's items, as the PivotTable shows them: only items
 * with records (unless Show items with no data), sorted as each field
 * says, A to Z by label or by a value field's totals.
 */
export function buildAxis(pd: PivotData, axis: 'rows' | 'cols'): AxisNode {
  const fields = axisFields(pd, axis);
  const { table } = pd;
  const root: AxisNode = {
    level: -1,
    field: -1,
    item: -1,
    path: [],
    children: [],
    collapsed: false,
  };

  const total = (path: number[], data: number) =>
    axis === 'rows' ? pd.value(path, [], data) : pd.value([], path, data);

  const grow = (node: AxisNode, records: readonly number[]) => {
    const level = node.level + 1;
    const field = fields[level];
    if (field === undefined) return;
    if (field === VALUES_FIELD) {
      node.children = table.data.map((_, d) => ({
        level,
        field,
        item: d,
        path: node.path,
        data: d,
        children: [],
        collapsed: false,
        parent: node,
      }));
      for (const child of node.children) grow(child, records);
      return;
    }
    const options = table.fields[field];
    const { items, ofRecord } = pd.items(field);
    const byItem = new Map<number, number[]>();
    for (const r of records) {
      const item = ofRecord[r] ?? 0;
      let list = byItem.get(item);
      if (!list) byItem.set(item, (list = []));
      list.push(r);
    }
    if (options?.showEmpty)
      items.forEach((item, index) => {
        if (!byItem.has(index) && !itemIn(options.hidden, item.value)) byItem.set(index, []);
      });
    const last = level === fields.length - 1;
    const children: AxisNode[] = [...byItem.keys()].map((item) => ({
      level,
      field,
      item,
      path: [...node.path, item],
      data: node.data,
      children: [],
      collapsed: !last && !!options && itemIn(options.collapsed, items[item]?.value ?? null),
      parent: node,
    }));
    const sort = options?.sort ?? 'manual';
    if (sort !== 'manual') {
      const sign = sort === 'descending' ? -1 : 1;
      const by = options?.sortBy;
      if (by !== undefined && table.data[by]) {
        const key = (child: AxisNode) => {
          const v = total(child.path, by);
          return typeof v === 'number' ? v : -Infinity;
        };
        children.sort((a, b) => sign * (key(a) - key(b)) || a.item - b.item);
      } else {
        children.sort((a, b) => {
          const x = items[a.item];
          const y = items[b.item];
          if (!x || !y) return 0;
          // Blanks stay last whichever way the field sorts.
          if (x.blank !== y.blank) return x.blank ? 1 : -1;
          return sign * compareItems(x, y);
        });
      }
    } else children.sort((a, b) => a.item - b.item);
    node.children = children;
    for (const child of children) grow(child, byItem.get(child.item) ?? []);
  };
  grow(root, pd.records);
  return root;
}

/** The nodes of a tree in display order, root first, descending into collapsed ones too. */
export function* walk(node: AxisNode): Generator<AxisNode> {
  yield node;
  for (const child of node.children) yield* walk(child);
}
