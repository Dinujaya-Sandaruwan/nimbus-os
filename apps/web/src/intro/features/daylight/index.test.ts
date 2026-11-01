import { describe, expect, it } from 'vitest';

import { createDaylightCycle, pinnedTimeOfDay, timeOfDayAt, wallClockTime } from './index';

const at = (hours: number, minutes = 0) => new Date(2026, 10, 1, hours, minutes);

/** Runs the cycle long enough for any move and clock check to finish. */
function settle(cycle: ReturnType<typeof createDaylightCycle>): void {
  for (let i = 0; i < 30; i++) cycle.update(1);
}

describe('timeOfDayAt', () => {
  it('splits the day into day, evening and night', () => {
    expect(timeOfDayAt(at(6, 0))).toBe('night');
    expect(timeOfDayAt(at(6, 30))).toBe('day');
    expect(timeOfDayAt(at(16, 59))).toBe('day');
    expect(timeOfDayAt(at(17, 0))).toBe('evening');
    expect(timeOfDayAt(at(18, 59))).toBe('evening');
    expect(timeOfDayAt(at(19, 0))).toBe('night');
    expect(timeOfDayAt(at(0, 0))).toBe('night');
  });
});

describe('pinnedTimeOfDay', () => {
  it('reads the time from the query string', () => {
    expect(pinnedTimeOfDay('?time=evening')).toBe('evening');
    expect(pinnedTimeOfDay('?time=noon')).toBeNull();
    expect(pinnedTimeOfDay('')).toBeNull();
  });
});

describe('wallClockTime', () => {
  it('keeps the real time when the room shows the real part of the day', () => {
    const now = at(14, 20);
    expect(wallClockTime('day', now)).toBe(now);
  });

  it('moves the hour into the part of the day shown, keeping the minutes', () => {
    const shown = wallClockTime('day', at(6, 13));
    expect([shown.getHours(), shown.getMinutes()]).toEqual([12, 13]);
    expect(wallClockTime('evening', at(9, 5)).getHours()).toBe(18);
    expect(wallClockTime('night', at(12, 0)).getHours()).toBe(23);
  });
});

describe('createDaylightCycle', () => {
  it('starts at the time on the clock', () => {
    const levels: number[] = [];
    const cycle = createDaylightCycle((t) => levels.push(t), {
      clock: () => at(17, 30),
      pinned: null,
    });
    expect(cycle.timeOfDay).toBe('evening');
    expect(levels).toEqual([0.5]);
  });

  it('follows the clock into the evening', () => {
    let now = at(16, 50);
    let level = -1;
    const cycle = createDaylightCycle((t) => (level = t), { clock: () => now, pinned: null });
    expect(level).toBe(1);
    now = at(17, 5);
    settle(cycle);
    expect(cycle.timeOfDay).toBe('evening');
    expect(level).toBe(0.5);
  });

  it('keeps a pick until the clock moves on, then follows it again', async () => {
    let now = at(12);
    let level = -1;
    const cycle = createDaylightCycle((t) => (level = t), { clock: () => now, pinned: null });
    const change = cycle.next();
    settle(cycle);
    await change;
    expect(cycle.timeOfDay).toBe('evening');

    // Still daytime on the clock: the pick holds.
    settle(cycle);
    expect(level).toBe(0.5);

    // The clock reaches the evening, then the night: the room follows again.
    now = at(17, 10);
    settle(cycle);
    now = at(19, 10);
    settle(cycle);
    expect(cycle.timeOfDay).toBe('night');
    expect(level).toBe(0);
  });

  it('steps day, evening, night and back to day', () => {
    const cycle = createDaylightCycle(() => undefined, { clock: () => at(12), pinned: 'day' });
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      void cycle.next();
      settle(cycle);
      seen.push(cycle.timeOfDay);
    }
    expect(seen).toEqual(['evening', 'night', 'day']);
  });

  it('stays where the address pins it', () => {
    let now = at(12);
    const cycle = createDaylightCycle(() => undefined, { clock: () => now, pinned: 'night' });
    now = at(18);
    settle(cycle);
    expect(cycle.timeOfDay).toBe('night');
  });
});
