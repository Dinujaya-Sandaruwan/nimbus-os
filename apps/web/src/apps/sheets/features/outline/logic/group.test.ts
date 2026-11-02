import { describe, expect, it } from 'vitest';

import { createSheet } from '../../../shared/model/sheet';

import {
  axisOf,
  clearOutline,
  group,
  GROUP_TOO_DEEP,
  hideDetail,
  outlineGroups,
  sheetPatch,
  showDetail,
  showLevel,
  ungroup,
  type AxisOutline,
} from './group';

const empty = (): AxisOutline => axisOf(createSheet(1, 'S'), 'rows');

function grouped(...spans: [number, number][]): AxisOutline {
  let state = empty();
  for (const [from, to] of spans) {
    const next = group(state, from, to);
    if ('problem' in next) throw new Error(next.problem);
    state = next;
  }
  return state;
}

const sorted = (set: Set<number>) => [...set].sort((a, b) => a - b);

describe('group and ungroup', () => {
  it('nests groups one level deeper each time, up to seven', () => {
    const state = grouped([1, 6], [2, 3]);
    expect(outlineGroups(state)).toEqual([
      { level: 1, start: 1, end: 6, summary: 7, collapsed: false },
      { level: 2, start: 2, end: 3, summary: 4, collapsed: false },
    ]);
    const deep = grouped(...Array.from({ length: 7 }, () => [0, 0] as [number, number]));
    expect(group(deep, 0, 0)).toEqual({ problem: GROUP_TOO_DEEP });
  });

  it('puts the summary above the group when summaries aren’t below', () => {
    const state = { ...grouped([3, 4]), summaryAfter: false };
    expect(outlineGroups(state)[0]).toMatchObject({ start: 3, end: 4, summary: 2 });
  });

  it('ungroups a level, showing rows that leave a collapsed group', () => {
    const state = hideDetail(grouped([1, 4]), 2);
    expect(sorted(state.hidden)).toEqual([1, 2, 3, 4]);
    const next = ungroup(state, 1, 4);
    expect(next.levels.size).toBe(0);
    expect(next.hidden.size).toBe(0);
    expect(next.collapsed.size).toBe(0);
  });
});

describe('detail and levels', () => {
  it('hides and shows detail, keeping inner collapsed groups hidden', () => {
    let state = grouped([1, 6], [2, 3]);
    state = hideDetail(state, 2);
    expect(sorted(state.collapsed)).toEqual([4]);
    state = hideDetail(state, 5);
    expect(sorted(state.hidden)).toEqual([1, 2, 3, 4, 5, 6]);
    state = showDetail(state, 7);
    expect(sorted(state.hidden)).toEqual([2, 3]);
    expect(sorted(state.collapsed)).toEqual([4]);
    state = showDetail(state, 4);
    expect(state.hidden.size).toBe(0);
  });

  it('shows the rows above a level button’s level', () => {
    const state = grouped([1, 6], [2, 3]);
    const one = showLevel(state, 1);
    expect(sorted(one.hidden)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(sorted(one.collapsed)).toEqual([4, 7]);
    const two = showLevel(one, 2);
    expect(sorted(two.hidden)).toEqual([2, 3]);
    expect(sorted(two.collapsed)).toEqual([4]);
    expect(showLevel(two, 3).hidden.size).toBe(0);
  });

  it('clears the outline and drops it from the sheet', () => {
    const sheet = createSheet(1, 'S');
    const state = clearOutline(showLevel(grouped([1, 2]), 1));
    const patch = sheetPatch(sheet, 'rows', state);
    expect(patch.outline).toBeUndefined();
    expect(sorted(patch.hiddenRows!)).toEqual([1, 2]);
    expect(sheetPatch(sheet, 'cols', grouped([4, 5])).outline?.cols.get(4)).toBe(1);
  });
});
