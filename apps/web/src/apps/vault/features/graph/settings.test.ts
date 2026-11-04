import { afterEach, describe, expect, it } from 'vitest';

import {
  cleanGraphSettings,
  DEFAULT_GRAPH_SETTINGS,
  isDefaultGraphSettings,
  loadGraphSettings,
  saveGraphSettings,
} from './settings';

afterEach(() => localStorage.clear());

describe('cleanGraphSettings', () => {
  it('takes the usual values for what is missing or junk', () => {
    expect(cleanGraphSettings(null)).toEqual(DEFAULT_GRAPH_SETTINGS);
    expect(cleanGraphSettings({ repel: 'lots', nodeSize: 2 })).toEqual({
      ...DEFAULT_GRAPH_SETTINGS,
      nodeSize: 2,
    });
  });

  it('refuses a value outside what the controls allow', () => {
    expect(cleanGraphSettings({ linkLength: 9000 }).linkLength).toBe(
      DEFAULT_GRAPH_SETTINGS.linkLength,
    );
  });
});

describe('saved settings', () => {
  it('come back as they were saved', () => {
    const settings = { ...DEFAULT_GRAPH_SETTINGS, repel: 3 };
    saveGraphSettings(settings);
    expect(loadGraphSettings()).toEqual(settings);
    expect(isDefaultGraphSettings(settings)).toBe(false);
  });

  it('start as the usual ones, even with something unreadable stored', () => {
    expect(isDefaultGraphSettings(loadGraphSettings())).toBe(true);
    localStorage.setItem('vault:graph-settings', '{not json');
    expect(loadGraphSettings()).toEqual(DEFAULT_GRAPH_SETTINGS);
  });
});
