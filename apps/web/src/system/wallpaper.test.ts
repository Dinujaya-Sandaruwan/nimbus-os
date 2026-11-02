import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { findWallpaper } from '@/assets/wallpapers';
import { type Appearance, DEFAULT_SETTINGS, useSettingsStore } from '@/stores/settings';

import { useThemeWallpaper } from './wallpaper';

/** Stands in for the computer's theme, which can change while the desktop is open. */
function hostTheme(startsDark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: startsDark,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal('matchMedia', () => query);
  return (dark: boolean) => {
    query.matches = dark;
    listeners.forEach((listener) => listener());
  };
}

const url = (id: string) => findWallpaper(id).url;

/** The store hands back the save's promise, which `act` would otherwise wait on. */
function pickTheme(appearance: Appearance) {
  act(() => {
    useSettingsStore.getState().update({ appearance });
  });
}

describe('the wallpaper for the theme in use', () => {
  beforeEach(() => useSettingsStore.setState(DEFAULT_SETTINGS));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('differs between the themes out of the box', () => {
    expect(DEFAULT_SETTINGS.wallpaperLight).not.toBe(DEFAULT_SETTINGS.wallpaperDark);
  });

  it('follows the theme of the computer, even as it changes', () => {
    const setHostDark = hostTheme(true);
    const { result } = renderHook(() => useThemeWallpaper());
    expect(result.current?.url).toBe(url(DEFAULT_SETTINGS.wallpaperDark));
    act(() => setHostDark(false));
    expect(result.current?.url).toBe(url(DEFAULT_SETTINGS.wallpaperLight));
  });

  it('stops following the computer once the user picks a theme', () => {
    hostTheme(true);
    const { result } = renderHook(() => useThemeWallpaper());
    pickTheme('light');
    expect(result.current?.url).toBe(url(DEFAULT_SETTINGS.wallpaperLight));
  });

  it('shows the picture the user set for that theme, leaving the other alone', () => {
    hostTheme(false);
    useSettingsStore.getState().update({ wallpaperLight: 'horizon' });
    const { result } = renderHook(() => useThemeWallpaper());
    expect(result.current?.url).toBe(url('horizon'));
    pickTheme('dark');
    expect(result.current?.url).toBe(url(DEFAULT_SETTINGS.wallpaperDark));
  });
});
