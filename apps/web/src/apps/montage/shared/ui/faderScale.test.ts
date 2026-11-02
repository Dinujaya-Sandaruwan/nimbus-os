import { describe, expect, it } from 'vitest';

import { faderDb, faderPosition, formatDb, panLabel, parseDb, SILENT } from './faderScale';

describe('fader', () => {
  it('runs from silence to +6 dB, with 0 dB high on the throw', () => {
    expect(faderDb(0)).toBe(SILENT);
    expect(faderDb(1)).toBe(6);
    expect(faderPosition(0)).toBeCloseTo(0.794, 3);
    expect(faderPosition(SILENT)).toBe(0);
  });

  it('turns positions and levels into each other', () => {
    for (const db of [-40, -12, -3.5, 0, 4]) expect(faderDb(faderPosition(db))).toBe(db);
  });

  it('shows and reads levels', () => {
    expect(formatDb(3)).toBe('+3.0');
    expect(formatDb(-0.01)).toBe('0.0');
    expect(formatDb(SILENT)).toBe('-∞');
    expect(parseDb('-inf')).toBe(SILENT);
    expect(parseDb(' -6.5 dB')).toBe(-6.5);
    expect(parseDb('loud')).toBeNull();
    expect([panLabel(-0.4), panLabel(0.001), panLabel(1)]).toEqual(['L40', '0', 'R100']);
  });
});
