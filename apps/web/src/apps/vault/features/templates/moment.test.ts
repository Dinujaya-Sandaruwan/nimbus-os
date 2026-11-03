import { describe, expect, it } from 'vitest';

import { formatMoment } from './moment';

const date = new Date(2026, 0, 3, 15, 4, 9);

describe('formatMoment', () => {
  it.each([
    ['YYYY-MM-DD', '2026-01-03'],
    ['YY/M/D', '26/1/3'],
    ['MMMM Do, YYYY', 'January 3rd, 2026'],
    ['ddd, MMM DD', 'Sat, Jan 03'],
    ['dddd', 'Saturday'],
    ['HH:mm:ss', '15:04:09'],
    ['h:mm A', '3:04 PM'],
    ['YYYY/MM/YYYY-MM-DD', '2026/01/2026-01-03'],
    ['[Week] WW', 'Week 01'],
    ['[YYYY] YYYY', 'YYYY 2026'],
    ['DDD', '3'],
    ['Q', '1'],
  ])('writes %s as %s', (format, expected) => {
    expect(formatMoment(date, format)).toBe(expected);
  });

  it('uses the ISO week, which can belong to the year before', () => {
    expect(formatMoment(new Date(2021, 0, 3), 'GGGG-[W]WW')).toBe('2020-W53');
    expect(formatMoment(new Date(2021, 0, 4), 'GGGG-[W]WW')).toBe('2021-W01');
  });

  it('gets ordinals right in the teens', () => {
    expect(formatMoment(new Date(2026, 0, 11), 'Do')).toBe('11th');
    expect(formatMoment(new Date(2026, 0, 22), 'Do')).toBe('22nd');
  });
});
