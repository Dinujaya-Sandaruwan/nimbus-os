import { describe, expect, it } from 'vitest';

import { selectAll, type Checklist } from './checklist';
import {
  allTick,
  anyTicked,
  branchTick,
  daysUnder,
  joinSelections,
  tickAll,
  tickDays,
  tickValue,
} from './checklistTicks';

const checklist: Checklist = {
  kind: 'text',
  values: [
    { text: 'Ann', value: 'Ann' },
    { text: 'Bob', value: 'Bob' },
  ],
  dates: [
    {
      year: 2026,
      months: [
        { month: 1, days: [1, 2] },
        { month: 3, days: [5] },
      ],
    },
  ],
  blanks: true,
};
const year = checklist.dates[0] ?? { year: 0, months: [] };

describe('checklist ticks', () => {
  it('fills a branch in part when only some of it is ticked', () => {
    const all = selectAll(checklist);
    expect(allTick(checklist, all)).toBe(true);
    const less = tickDays(all, ['2026-1-2'], false);
    expect(branchTick(less, year)).toBe('mixed');
    expect(branchTick(less, year, year.months[1])).toBe(true);
    expect(allTick(checklist, less)).toBe('mixed');
    expect(branchTick(tickDays(less, daysUnder(year), false), year)).toBe(false);
  });

  it('ticks and clears all, values and blanks', () => {
    const none = tickAll(checklist, selectAll(checklist), false);
    expect(anyTicked(none)).toBe(false);
    expect(allTick(checklist, none)).toBe(false);
    const bob = tickValue(none, 'BOB', true);
    expect([...bob.values]).toEqual(['bob']);
    expect(allTick(checklist, bob)).toBe('mixed');
  });

  it('adds one selection to another', () => {
    const none = tickAll(checklist, selectAll(checklist), false);
    const joined = joinSelections(tickValue(none, 'Ann', true), {
      ...tickDays(none, ['2026-3-5'], true),
      blank: true,
    });
    expect(joined).toEqual({ values: new Set(['ann']), days: new Set(['2026-3-5']), blank: true });
  });
});
