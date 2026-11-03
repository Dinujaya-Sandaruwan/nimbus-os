import { describe, expect, it } from 'vitest';

import { migratePrefs } from './prefs';

describe('migratePrefs', () => {
  it('turns the old default Height into no raise at all', () => {
    expect(migratePrefs({ subtitleLift: 0.06 }, 1).subtitleLift).toBe(0);
  });

  it('keeps a Height someone chose', () => {
    expect(migratePrefs({ subtitleLift: 0.14 }, 1).subtitleLift).toBe(0.14);
  });

  it('leaves newer settings alone', () => {
    expect(migratePrefs({ subtitleLift: 0.06 }, 2).subtitleLift).toBe(0.06);
  });
});
