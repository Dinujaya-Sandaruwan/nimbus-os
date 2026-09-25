import { describe, expect, it } from 'vitest';

import { formatBigClock, formatRelative } from './time';

describe('formatBigClock', () => {
  it('shows 12-hour time without padding or suffix', () => {
    expect(formatBigClock(new Date(2026, 8, 25, 0, 5))).toBe('12:05');
    expect(formatBigClock(new Date(2026, 8, 25, 13, 42))).toBe('1:42');
  });

  it('supports 24-hour time', () => {
    expect(formatBigClock(new Date(2026, 8, 25, 13, 42), true)).toBe('13:42');
  });
});

describe('formatRelative', () => {
  it('describes recent times briefly', () => {
    const now = 1_000_000_000;
    expect(formatRelative(now - 10_000, now)).toBe('now');
    expect(formatRelative(now - 5 * 60_000, now)).toBe('5m ago');
    expect(formatRelative(now - 3 * 3_600_000, now)).toBe('3h ago');
  });
});
