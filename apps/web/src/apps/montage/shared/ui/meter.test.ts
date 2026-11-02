import { describe, expect, it } from 'vitest';

import { clips, holdPeak, meterFraction } from './meter';

describe('meter scale', () => {
  it('maps dB between the floor and 0 dBFS', () => {
    expect(meterFraction(-Infinity)).toBe(0);
    expect(meterFraction(-60)).toBe(0);
    expect(meterFraction(-30)).toBeCloseTo(0.5);
    expect(meterFraction(0)).toBe(1);
    expect(meterFraction(3)).toBe(1);
  });

  it('holds a peak, then lets it fall towards the level', () => {
    const start = holdPeak({ db: -Infinity, at: 0 }, -6, 0);
    expect(start).toEqual({ db: -6, at: 0 });
    expect(holdPeak(start, -20, 1).db).toBe(-6);
    const falling = holdPeak(start, -20, 2);
    expect(falling.db).toBeCloseTo(-16);
    expect(holdPeak(falling, -20, 3).db).toBe(-20);
    expect(holdPeak(falling, -3, 2.1)).toEqual({ db: -3, at: 2.1 });
  });

  it('clips at 0 dBFS', () => {
    expect(clips(-0.1)).toBe(false);
    expect(clips(0)).toBe(true);
  });
});
