import type { CellRef, RangeRef } from '../../shared/model/address';
import type { Sheet } from '../../shared/model/sheet';
import { createSortState, valueCondition, type SortState } from '../../shared/model/sort';
import type { StyleTable } from '../../shared/model/styles';

import { cellStyle, fillColor } from './colors';
import type { SortTarget } from './region';
import type { CellIcon } from './sort';

/**
 * The one-click sorts: Sort A to Z and Z to A on the Data tab and the
 * right-click Sort menu's Put Selected Cell Color, Font Color or Icon On
 * Top. They sort by the active cell's column.
 */
export type QuickSort = 'ascending' | 'descending' | 'cellColor' | 'fontColor' | 'icon';

/** A target's data: its range less the header row, or less the header column when `byColumns`. */
export function dataRange(
  target: Pick<SortTarget, 'range' | 'header'>,
  byColumns = false,
): RangeRef {
  const { range, header } = target;
  if (!header) return { ...range };
  return byColumns ? { ...range, left: range.left + 1 } : { ...range, top: range.top + 1 };
}

/**
 * The sort a one-click sort makes of `target`, keyed on the active cell's
 * column (the target's nearest column when the cell is outside it).
 */
export function quickSortState(
  sheet: Sheet,
  target: Pick<SortTarget, 'range' | 'header'>,
  active: CellRef,
  kind: QuickSort,
  options: { styles: StyleTable; iconAt?: (row: number, col: number) => CellIcon | undefined },
): SortState {
  const data = dataRange(target);
  const col = Math.min(Math.max(active.col, data.left), data.right);
  const key = { top: data.top, left: col, bottom: data.bottom, right: col };
  const condition = valueCondition(key, kind === 'descending');
  if (kind === 'cellColor' || kind === 'fontColor') {
    const style = cellStyle(sheet, active.row, active.col, options.styles);
    condition.sortBy = kind;
    condition.color = kind === 'cellColor' ? fillColor(style) : style.fontColor;
  } else if (kind === 'icon') {
    const icon = options.iconAt?.(active.row, active.col);
    condition.sortBy = 'icon';
    condition.iconSet = icon?.iconSet ?? '3TrafficLights1';
    if (icon) condition.iconId = icon.iconId;
  }
  return createSortState(data, [condition]);
}
