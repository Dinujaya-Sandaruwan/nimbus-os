import { useEffect } from 'react';

import { DEFAULT_WALLPAPERS, findWallpaper } from '@/assets/wallpapers';
import { CUSTOM_PREFIX, useCustomWallpapers } from '@/stores/custom-wallpapers';
import { useSettingsStore } from '@/stores/settings';
import { useIsDark } from '@/system/theme';

export interface WallpaperPicture {
  url: string;
  thumbnail: string;
}

/**
 * The picture for the theme showing now. A custom picture is `null` until it
 * has loaded; a missing one falls back to the theme's default instead of
 * leaving the desktop empty.
 */
export function useThemeWallpaper(): WallpaperPicture | null {
  const dark = useIsDark();
  const id = useSettingsStore((s) => (dark ? s.wallpaperDark : s.wallpaperLight));
  const customItems = useCustomWallpapers((s) => s.items);
  const customLoaded = useCustomWallpapers((s) => s.loaded);
  useEffect(() => {
    void useCustomWallpapers.getState().load();
  }, []);

  if (!id.startsWith(CUSTOM_PREFIX)) return findWallpaper(id);
  const picture = customItems.find((item) => `${CUSTOM_PREFIX}${item.id}` === id);
  if (picture) return { url: picture.url, thumbnail: picture.url };
  return customLoaded
    ? findWallpaper(dark ? DEFAULT_WALLPAPERS.dark : DEFAULT_WALLPAPERS.light)
    : null;
}
