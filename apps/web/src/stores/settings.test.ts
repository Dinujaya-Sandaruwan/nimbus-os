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

describe('settings saved before the dock was filled', () => {
  const OLD_DEFAULT = ['files', 'launcher', 'terminal', 'editor', 'appcenter', 'web', 'settings'];
  const NEW_PINS = [
    'writer',
    'sheets',
    'slides',
    'studio',
    'montage',
    'viewer',
    'music',
    'books',
    'monitor',
  ];

  it('gives a dock nobody changed the new default, in its order', () => {
    const migrated = migrateSettings({ dockApps: OLD_DEFAULT }, 2);
    expect(migrated.dockApps).toEqual(DEFAULT_SETTINGS.dockApps);
  });

  it('adds the new apps to a customised dock and keeps what the user pinned', () => {
    const saved = ['saano', 'terminal', 'calculator', 'files', 'launcher'];
    const { dockApps } = migrateSettings({ dockApps: saved }, 2);
    expect(dockApps).toEqual(expect.arrayContaining([...saved, ...NEW_PINS]));
    expect(dockApps.filter((id) => saved.includes(id))).toEqual(saved);
  });

  it('puts a new app after its nearest neighbour in the default order', () => {
    const { dockApps } = migrateSettings({ dockApps: ['terminal', 'launcher'] }, 2);
    expect(dockApps.indexOf('writer')).toBeGreaterThan(dockApps.indexOf('launcher'));
    expect(dockApps.indexOf('monitor')).toBeGreaterThan(dockApps.indexOf('terminal'));
  });

  it('does not bring back an app the user had already removed from the old dock', () => {
    const saved = OLD_DEFAULT.filter((id) => id !== 'terminal');
    const { dockApps } = migrateSettings({ dockApps: saved }, 2);
    expect(dockApps).not.toContain('terminal');
    expect(dockApps).toContain('writer');
  });

  it('does not repeat an app the user had already pinned', () => {
    const { dockApps } = migrateSettings({ dockApps: ['music', 'files'] }, 2);
    expect(dockApps.filter((id) => id === 'music')).toHaveLength(1);
  });

  it('leaves a later removal alone, because it only runs once', () => {
    const removed = DEFAULT_SETTINGS.dockApps.filter((id) => id !== 'writer');
    expect(migrateSettings({ dockApps: removed }, 3).dockApps).toEqual(removed);
  });

  it('pins Cinema beside Music once, and leaves it alone after', () => {
    expect(migrateSettings({ dockApps: ['files', 'music', 'terminal'] }, 3).dockApps).toEqual([
      'files',
      'music',
      'cinema',
      'terminal',
    ]);
    expect(migrateSettings({ dockApps: ['files'] }, 3).dockApps).toEqual(['files', 'cinema']);
    expect(migrateSettings({ dockApps: ['cinema', 'music'] }, 3).dockApps).toEqual([
      'cinema',
      'music',
    ]);
    expect(migrateSettings({ dockApps: ['music'] }, 4).dockApps).toEqual(['music']);
  });

  it('still migrates the wallpaper and the dock together from version 1', () => {
    const migrated = migrateSettings({ wallpaper: 'custom:7', dockApps: OLD_DEFAULT }, 1);
    expect(migrated.wallpaperLight).toBe('custom:7');
    expect(migrated.dockApps).toEqual(DEFAULT_SETTINGS.dockApps);
  });
});

describe('the default settings', () => {
  it('pin the main apps to the dock, each once', () => {
    const { dockApps } = DEFAULT_SETTINGS;
    expect(new Set(dockApps).size).toBe(dockApps.length);
    expect(dockApps).toEqual(expect.arrayContaining(['writer', 'studio', 'viewer', 'music']));
  });

  it('follow the theme of the computer until the user picks one', () => {
    expect(DEFAULT_SETTINGS.appearance).toBe('auto');
  });
});
