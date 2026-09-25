import { describe, expect, it } from 'vitest';

import { formatBigClock } from './time';

describe('formatBigClock', () => {
  it('shows 12-hour time without padding or suffix', () => {
    expect(formatBigClock(new Date(2026, 8, 25, 0, 5))).toBe('12:05');
    expect(formatBigClock(new Date(2026, 8, 25, 13, 42))).toBe('1:42');
  });

  it('supports 24-hour time', () => {
    expect(formatBigClock(new Date(2026, 8, 25, 13, 42), true)).toBe('13:42');
  });
});
