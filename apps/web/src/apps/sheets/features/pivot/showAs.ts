import type { ShowValuesAs } from '../../shared/model/pivot';
import type { SummaryFunction } from '../../shared/model/summary';
import { cellError, isCellError, type CellValue } from '../../shared/model/values';
import type { PivotData } from './aggregate';
import type { AxisNode } from './axis';
import { itemKey } from './items';

/** Show Values As in the order the Value Field Settings list has them, with its names. */
export const SHOW_VALUES_AS: readonly {
  id: ShowValuesAs;
  label: string;
  base: 'none' | 'field' | 'item';
}[] = [
  { id: 'normal', label: 'No Calculation', base: 'none' },
  { id: 'percentOfTotal', label: '% of Grand Total', base: 'none' },
  { id: 'percentOfCol', label: '% of Column Total', base: 'none' },
  { id: 'percentOfRow', label: '% of Row Total', base: 'none' },
  { id: 'percent', label: '% Of', base: 'item' },
  { id: 'percentOfParentRow', label: '% of Parent Row Total', base: 'none' },
  { id: 'percentOfParentCol', label: '% of Parent Column Total', base: 'none' },
  { id: 'percentOfParent', label: '% of Parent Total', base: 'field' },
  { id: 'difference', label: 'Difference From', base: 'item' },
  { id: 'percentDiff', label: '% Difference From', base: 'item' },
  { id: 'runTotal', label: 'Running Total In', base: 'field' },
  { id: 'percentOfRunningTotal', label: '% Running Total In', base: 'field' },
  { id: 'rankAscending', label: 'Rank Smallest to Largest', base: 'field' },
  { id: 'rankDescending', label: 'Rank Largest to Smallest', base: 'field' },
  { id: 'index', label: 'Index', base: 'none' },
];

/** Whether a Show Values As choice gives a fraction, which shows as 0.00%. */
export function showsPercent(showAs: ShowValuesAs): boolean {
  return showAs.startsWith('percent');
}

const DIV0 = cellError('#DIV/0!');
const NA = cellError('#N/A');
const NULL = cellError('#NULL!');

function divide(a: CellValue, b: CellValue): CellValue {
  if (a === null) return null;
  if (isCellError(a)) return a;
  if (isCellError(b)) return b;
  if (typeof a !== 'number') return a;
  if (typeof b !== 'number' || b === 0) return DIV0;
  return a / b;
}

const num = (v: CellValue) => (typeof v === 'number' ? v : 0);

/**
 * A value cell as its value field's Show Values As shows it: the plain
 * summary, or a percentage, difference, running total, rank or index
 * worked out against totals, a parent or a base field's items, as Excel's
 * PivotTables do. Cells above the base field's level show blank, and a base
 * field that isn't on the rows or columns gives #N/A.
 */
export function showValue(
  pd: PivotData,
  row: AxisNode,
  col: AxisNode,
  data: number,
  fn?: SummaryFunction,
): CellValue {
  const field = pd.table.data[data];
  const v = (rowPath: readonly number[], colPath: readonly number[]) =>
    pd.value(rowPath, colPath, data, fn);
  const own = v(row.path, col.path);
  if (!field || field.showAs === 'normal') return own;
  switch (field.showAs) {
    case 'percentOfTotal':
      return divide(own, v([], []));
    case 'percentOfCol':
      return divide(own, v([], col.path));
    case 'percentOfRow':
      return divide(own, v(row.path, []));
    case 'percentOfParentRow':
      return row.path.length ? divide(own, v(row.path.slice(0, -1), col.path)) : divide(own, own);
    case 'percentOfParentCol':
      return col.path.length ? divide(own, v(row.path, col.path.slice(0, -1))) : divide(own, own);
    case 'index': {
      const rowTotal = v(row.path, []);
      const colTotal = v([], col.path);
      if (own === null) return null;
      return divide(num(own) * num(v([], [])), num(rowTotal) * num(colTotal));
    }
    default:
      break;
  }

  // The rest work along the base field, on whichever axis it is.
  const base = field.baseField;
  const onRows = base !== undefined && pd.rowFields.includes(base);
  const onCols = base !== undefined && pd.colFields.includes(base);
  if (!onRows && !onCols) return NA;
  const node = onRows ? row : col;
  const level = (onRows ? pd.rowFields : pd.colFields).indexOf(base);
  let anchor: AxisNode | undefined = node;
  while (anchor && anchor.field !== base) anchor = anchor.parent;
  const at = (path: readonly number[]) => (onRows ? v(path, col.path) : v(row.path, path));
  const suffix = node.path.slice(level + 1);

  if (field.showAs === 'percentOfParent')
    return anchor ? divide(own, at(node.path.slice(0, level + 1))) : divide(own, own);
  if (!anchor) return null;

  const siblings = (anchor.parent?.children ?? [anchor]).filter((s) => s.field === base);
  const index = siblings.indexOf(anchor);
  const sibling = (s: AxisNode) => at([...s.path, ...suffix]);

  switch (field.showAs) {
    case 'runTotal':
    case 'percentOfRunningTotal': {
      if (own === null) return null;
      let running = 0;
      for (let i = 0; i <= index; i++) {
        const value = sibling(siblings[i] ?? anchor);
        if (isCellError(value)) return value;
        running += num(value);
      }
      if (field.showAs === 'runTotal') return running;
      const whole = siblings.reduce((sum, s) => sum + num(sibling(s)), 0);
      return divide(running, whole);
    }
    case 'rankAscending':
    case 'rankDescending': {
      if (typeof own !== 'number') return own;
      const sign = field.showAs === 'rankAscending' ? 1 : -1;
      let rank = 1;
      for (const s of siblings) {
        const value = sibling(s);
        if (typeof value === 'number' && sign * (value - own) < 0) rank++;
      }
      return rank;
    }
    default:
      break;
  }

  // % Of, Difference From and % Difference From compare with a base item.
  const baseItem = field.baseItem ?? { type: 'previous' };
  let target: AxisNode | undefined;
  let item: number | undefined;
  if (baseItem.type === 'previous' || baseItem.type === 'next') {
    target = siblings[index + (baseItem.type === 'previous' ? -1 : 1)];
    if (!target) return field.showAs === 'percent' ? NULL : null;
    item = target.item;
  } else {
    const key = itemKey(baseItem.value);
    const found = pd
      .items(base)
      .items.findIndex(
        (entry) =>
          itemKey(entry.value) === key ||
          (typeof baseItem.value === 'string' &&
            entry.label.toLowerCase() === baseItem.value.toLowerCase()),
      );
    if (found < 0) return NA;
    item = found;
  }
  const basePath = [...node.path];
  basePath[level] = item;
  const baseValue = at(basePath);
  if (item === anchor.item) return field.showAs === 'percent' ? divide(own, own) : null;
  if (own === null) return null;
  if (isCellError(own)) return own;
  if (isCellError(baseValue)) return baseValue;
  switch (field.showAs) {
    case 'percent':
      return baseValue === null ? NULL : divide(own, baseValue);
    case 'difference':
      return num(own) - num(baseValue);
    case 'percentDiff':
      return baseValue === null ? NULL : divide(num(own) - num(baseValue), baseValue);
    default:
      return own;
  }
}
