import { describe, expect, it } from 'vitest';

import {
  formatClock,
  formatTimecode,
  frameRateLabel,
  framesToSeconds,
  nearestFrameRate,
  parseTimecode,
  secondsToFrames,
} from './time';

const R25 = { num: 25, den: 1 };
const R2997 = { num: 30000, den: 1001 };
const R5994 = { num: 60000, den: 1001 };

describe('time', () => {
  it('converts between frames and seconds', () => {
    expect(framesToSeconds(50, R25)).toBe(2);
    expect(secondsToFrames(2, R25)).toBe(50);
    expect(secondsToFrames(1.999, R25)).toBe(49);
    expect(secondsToFrames(framesToSeconds(1799, R2997), R2997)).toBe(1799);
  });

  it('formats non-drop timecode', () => {
    expect(formatTimecode(0, R25)).toBe('00:00:00:00');
    expect(formatTimecode(25 * 3661 + 7, R25)).toBe('01:01:01:07');
    expect(formatTimecode(-3, R25)).toBe('-00:00:00:03');
  });

  it('skips frame numbers in drop-frame timecode', () => {
    expect(formatTimecode(1799, R2997)).toBe('00;00;59;29');
    expect(formatTimecode(1800, R2997)).toBe('00;01;00;02');
    expect(formatTimecode(17982, R2997)).toBe('00;10;00;00');
    expect(formatTimecode(3600, R5994)).toBe('00;01;00;04');
  });

  it('reads timecode back', () => {
    expect(parseTimecode('01:01:01:07', R25)).toBe(25 * 3661 + 7);
    expect(parseTimecode('1:02:03', R25)).toBe((60 + 2) * 25 + 3);
    expect(parseTimecode('10203', R25)).toBe((60 + 2) * 25 + 3);
    expect(parseTimecode('00;01;00;02', R2997)).toBe(1800);
    expect(parseTimecode('00;10;00;00', R2997)).toBe(17982);
    expect(parseTimecode('+10', R25, 5)).toBe(15);
    expect(parseTimecode('-10', R25, 5)).toBe(0);
    expect(parseTimecode('abc', R25)).toBeNull();
  });

  it('names and snaps frame rates', () => {
    expect(frameRateLabel(R2997)).toBe('29.97');
    expect(frameRateLabel({ num: 48, den: 1 })).toBe('48');
    expect(nearestFrameRate(29.969)).toEqual(R2997);
    expect(nearestFrameRate(47.9)).toEqual({ num: 47900, den: 1000 });
  });

  it('formats clock durations', () => {
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(3725)).toBe('1:02:05');
  });
});
