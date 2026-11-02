import { cellName, parseA1, type RangeRef } from '../model/address';
import type { SortCondition, SortOn, SortState } from '../model/sort';

import { dxfFillColor, dxfFontColor, fillDxf, fontDxf } from './dxfColor';
import { attr, boolAttr, el, kids, numAttr } from './xml';

/**
 * `<sortState>` as a worksheet, an `<autoFilter>` and a table part keep
 * it (CT_SortState): the range sorted and up to 64 `<sortCondition>`s.
 */

/** A range as `ref` attributes hold it: `A1`, or `A1:D10`. */
export function refAttr(range: RangeRef): string {
  const first = cellName(range.top, range.left);
  return range.top === range.bottom && range.left === range.right
    ? first
    : `${first}:${cellName(range.bottom, range.right)}`;
}

/** A `ref` attribute as a range, `$` signs and all; undefined when it isn't one. */
export function readRef(value: string | null): RangeRef | undefined {
  const ref = value ? parseA1(value.trim()) : undefined;
  return ref && { top: ref.top, left: ref.left, bottom: ref.bottom, right: ref.right };
}

const SORT_ON: readonly SortOn[] = ['value', 'cellColor', 'fontColor', 'icon'];

/** Reads a `<sortState>`; `dxfs` are styles.xml's, which colour conditions point into. */
export function readSortState(node: Element, dxfs: readonly Element[]): SortState | undefined {
  const range = readRef(attr(node, 'ref'));
  if (!range) return undefined;
  const conditions: SortCondition[] = [];
  for (const child of kids(node, 'sortCondition')) {
    const ref = readRef(attr(child, 'ref'));
    if (!ref) continue;
    const by = attr(child, 'sortBy') as SortOn | null;
    const sortBy = by && SORT_ON.includes(by) ? by : 'value';
    const condition: SortCondition = {
      ref,
      descending: boolAttr(child, 'descending', false),
      sortBy,
    };
    const dxfId = numAttr(child, 'dxfId');
    if (sortBy === 'cellColor')
      condition.color = dxfId === undefined ? null : dxfFillColor(dxfs[dxfId]);
    if (sortBy === 'fontColor')
      condition.color = dxfId === undefined ? null : dxfFontColor(dxfs[dxfId]);
    if (sortBy === 'icon') {
      condition.iconSet = attr(child, 'iconSet') ?? '3Arrows';
      const iconId = numAttr(child, 'iconId');
      if (iconId !== undefined) condition.iconId = iconId;
    }
    const list = attr(child, 'customList');
    if (list) condition.customList = list.split(',');
    conditions.push(condition);
  }
  return {
    range,
    byColumns: boolAttr(node, 'columnSort', false),
    caseSensitive: boolAttr(node, 'caseSensitive', false),
    conditions,
  };
}

/** Writes a `<sortState>`, adding the dxfs its colour conditions need through `addDxf`. */
export function writeSortState(state: SortState, addDxf: (markup: string) => number): string {
  return el(
    'sortState',
    {
      columnSort: state.byColumns || undefined,
      caseSensitive: state.caseSensitive || undefined,
      ref: refAttr(state.range),
    },
    state.conditions.map((condition) => {
      const { sortBy, color } = condition;
      // No Cell Color and Automatic are written as a colour condition without a dxf.
      const dxfId =
        (sortBy === 'cellColor' || sortBy === 'fontColor') && color
          ? addDxf(sortBy === 'cellColor' ? fillDxf(color) : fontDxf(color))
          : undefined;
      return el('sortCondition', {
        descending: condition.descending || undefined,
        sortBy: sortBy === 'value' ? undefined : sortBy,
        ref: refAttr(condition.ref),
        customList: condition.customList?.join(','),
        dxfId,
        iconSet: sortBy === 'icon' ? condition.iconSet : undefined,
        iconId: sortBy === 'icon' ? condition.iconId : undefined,
      });
    }),
  );
}
