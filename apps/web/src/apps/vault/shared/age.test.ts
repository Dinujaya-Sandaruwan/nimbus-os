import { describe, expect, it } from 'vitest';

import { ageOf } from './age';

const now = new Date(2026, 5, 15, 14, 0).getTime();

describe('ageOf', () => {
  it.each([
    [new Date(2026, 5, 15, 13, 59, 30), 'Just now'],
    [new Date(2026, 5, 15, 13, 55), '5 min'],
    [new Date(2026, 5, 15, 11, 0), '3 h'],
    [new Date(2026, 5, 14, 23, 0), 'Yesterday'],
    [new Date(2026, 5, 12, 9, 0), '3 days'],
  ])('says %s is %s', (time, expected) => {
    expect(ageOf(time.getTime(), now)).toBe(expected);
  });

  it('calls a note from before midnight yesterday, even an hour on', () => {
    const late = new Date(2026, 5, 15, 0, 30).getTime();
    expect(ageOf(new Date(2026, 5, 14, 23, 30).getTime(), late)).toBe('Yesterday');
  });

  it('gives the date after a week, with the year only when it differs', () => {
    expect(ageOf(new Date(2026, 2, 4).getTime(), now)).not.toMatch(/2026/);
    expect(ageOf(new Date(2024, 2, 4).getTime(), now)).toMatch(/2024/);
  });

  it('copes with a clock set behind the file', () => {
    expect(ageOf(now + 5000, now)).toBe('Just now');
  });
});
