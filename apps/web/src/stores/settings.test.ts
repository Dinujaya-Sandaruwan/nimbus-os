import { describe, expect, it } from 'vitest';

import { DEFAULT_SETTINGS, migrateSettings } from './settings';

describe('settings saved with one wallpaper for both themes', () => {
  it('moves the old default to the new pair of pictures', () => {
    const migrated = migrateSettings({ wallpaper: 'aurora' }, 1);
    expect(migrated.wallpaperLight).toBe(DEFAULT_SETTINGS.wallpaperLight);
    expect(migrated.wallpaperDark).toBe(DEFAULT_SETTINGS.wallpaperDark);
    expect(migrated.wallpaperLight).not.toBe(migrated.wallpaperDark);
  });

  it('keeps a picture the user chose in both themes', () => {
    const migrated = migrateSettings({ wallpaper: 'custom:7' }, 1);
    expect(migrated.wallpaperLight).toBe('custom:7');
    expect(migrated.wallpaperDark).toBe('custom:7');
  });

  it('keeps Dunes turning into its night version in the dark', () => {
    const migrated = migrateSettings({ wallpaper: 'dunes' }, 1);
    expect(migrated.wallpaperLight).toBe('dunes');
    expect(migrated.wallpaperDark).toBe('midnight');
  });

  it('keeps everything else that was saved, and drops the old field', () => {
    const migrated = migrateSettings({ wallpaper: 'ember', appearance: 'dark', volume: 0.2 }, 1);
    expect(migrated.appearance).toBe('dark');
    expect(migrated.volume).toBe(0.2);
    expect(migrated).not.toHaveProperty('wallpaper');
  });
});

describe('the default settings', () => {
  it('follow the theme of the computer until the user picks one', () => {
    expect(DEFAULT_SETTINGS.appearance).toBe('auto');
  });
});
