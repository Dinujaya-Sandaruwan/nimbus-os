import { describe, expect, it } from 'vitest';

import { cleanPreferences, DEFAULT_PREFERENCES } from './preferences';

describe('preferences', () => {
  it('fills in what’s missing and keeps values in range', () => {
    expect(cleanPreferences({})).toEqual(DEFAULT_PREFERENCES);
    expect(
      cleanPreferences({
        newProject: {
          stillDuration: 0,
          videoTransitionDuration: 2.345,
          audioTransitionDuration: NaN,
        },
        autosave: false,
        autosaveMinutes: 999,
        autosaveVersions: 2.6,
      }),
    ).toEqual({
      newProject: { stillDuration: 0.1, videoTransitionDuration: 2.35, audioTransitionDuration: 1 },
      autosave: false,
      autosaveMinutes: 120,
      autosaveVersions: 3,
    });
  });
});
