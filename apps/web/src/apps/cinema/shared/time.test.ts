import { describe, expect, it } from 'vitest';

import { chapterAt, clock, runtime, worthResuming } from './time';

describe('clock', () => {
  it('shows hours only when there are any', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(65.9)).toBe('1:05');
    expect(clock(3723)).toBe('1:02:03');
    expect(clock(Number.NaN)).toBe('0:00');
    expect(clock(-4)).toBe('0:00');
  });
});

describe('runtime', () => {
  it("says a film's length in words", () => {
    expect(runtime(90)).toBe('1:30');
    expect(runtime(1500)).toBe('25 min');
    expect(runtime(6480)).toBe('1 hr 48 min');
    expect(runtime(7200)).toBe('2 hr');
  });
});

describe('chapterAt', () => {
  const chapters = [{ start: 0 }, { start: 60 }, { start: 120 }];

  it('finds the chapter a time is in', () => {
    expect(chapterAt(chapters, 59)).toBe(chapters[0]);
    expect(chapterAt(chapters, 60)).toBe(chapters[1]);
    expect(chapterAt(chapters, 999)).toBe(chapters[2]);
    expect(chapterAt([], 5)).toBeNull();
    expect(chapterAt([{ start: 10 }], 5)).toBeNull();
  });
});

describe('worthResuming', () => {
  it('leaves out the opening moments and the end', () => {
    expect(worthResuming(10, 6000)).toBe(false);
    expect(worthResuming(3000, 6000)).toBe(true);
    expect(worthResuming(5800, 6000)).toBe(false);
    expect(worthResuming(70, 90)).toBe(false);
    expect(worthResuming(100, 0)).toBe(false);
  });
});
