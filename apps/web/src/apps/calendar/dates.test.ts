import { describe, expect, it } from 'vitest';

import type { CalendarEvent, Occurrence } from '@/lib/ics';

import {
  addMonths,
  fromInputs,
  layoutDay,
  monthGrid,
  onDay,
  startOfWeek,
  toDateInput,
} from './dates';

function occurrence(start: Date, end: Date, allDay = false): Occurrence {
  const event: CalendarEvent = {
    uid: `${start.getTime()}`,
    title: '',
    start,
    end,
    allDay,
    location: '',
    notes: '',
    repeat: null,
  };
  return { event, start, end };
}

const at = (h: number, m = 0) => new Date(2026, 8, 25, h, m);

describe('calendar dates', () => {
  it('starts weeks on the chosen day', () => {
    expect(startOfWeek(new Date(2026, 8, 25)).getDate()).toBe(20); // Sunday 20 Sept
    expect(startOfWeek(new Date(2026, 8, 25), 1).getDate()).toBe(21); // Monday 21 Sept
  });

  it('builds a six-week month grid', () => {
    const grid = monthGrid(new Date(2026, 8, 15));
    expect(grid).toHaveLength(42);
    expect(grid[0]?.getDate()).toBe(30); // Sunday 30 August
    expect(grid[2]?.getDate()).toBe(1); // Tuesday 1 September
  });

  it('adds months without overflowing short ones', () => {
    const next = addMonths(new Date(2026, 0, 31), 1);
    expect([next.getMonth(), next.getDate()]).toEqual([1, 28]);
  });

  it('lists a day’s events with all-day ones first', () => {
    const items = [
      occurrence(at(9), at(10)),
      occurrence(at(0), at(24), true),
      occurrence(new Date(2026, 8, 26, 9), new Date(2026, 8, 26, 10)),
    ];
    const today = onDay(items, at(12));
    expect(today.map((o) => o.event.allDay)).toEqual([true, false]);
  });

  it('puts overlapping events side by side', () => {
    const placed = layoutDay(
      [occurrence(at(9), at(11)), occurrence(at(10), at(12)), occurrence(at(13), at(14))],
      at(0),
    );
    expect(placed.map((p) => [p.top, p.column, p.columns])).toEqual([
      [540, 0, 2],
      [600, 1, 2],
      [780, 0, 1],
    ]);
  });

  it('reuses a column once its event ends', () => {
    const placed = layoutDay(
      [occurrence(at(9), at(12)), occurrence(at(9), at(10)), occurrence(at(10), at(11))],
      at(0),
    );
    expect(placed.map((p) => [p.column, p.columns])).toEqual([
      [0, 2],
      [1, 2],
      [1, 2],
    ]);
  });

  it('converts to and from input values', () => {
    expect(toDateInput(at(9))).toBe('2026-09-25');
    expect(fromInputs('2026-09-25', '09:30')?.getTime()).toBe(at(9, 30).getTime());
    expect(fromInputs('nope')).toBeNull();
  });
});
