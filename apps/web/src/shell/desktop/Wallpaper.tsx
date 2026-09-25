import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';

import { DEFAULT_WALLPAPER, resolveWallpaper } from '@/assets/wallpapers';
import { CUSTOM_PREFIX, useCustomWallpapers } from '@/stores/custom-wallpapers';
import { useSettingsStore } from '@/stores/settings';
import { useIsDark } from '@/system/theme';

import styles from './Wallpaper.module.css';

interface WallpaperProps {
  /** Blur radius in pixels, used by the lock screen. */
  blur?: number;
  /** Darkens the wallpaper, between 0 and 1. */
  dim?: number;
}

/** Decodes an image before it is shown so wallpaper changes never flash. */
function useDecodedImage(url: string | null): string | null {
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const image = new Image();
    image.src = url;
    image.decode().then(
      () => !cancelled && setReady(url),
      () => !cancelled && setReady(url),
    );
    return () => {
      cancelled = true;
    };
  }, [url]);
  return ready;
}

export function Wallpaper({ blur = 0, dim = 0 }: WallpaperProps) {
  const id = useSettingsStore((s) => s.wallpaper);
  const dark = useIsDark();
  const customItems = useCustomWallpapers((s) => s.items);
  const customLoaded = useCustomWallpapers((s) => s.loaded);
  useEffect(() => {
    void useCustomWallpapers.getState().load();
  }, []);
  // A custom picture shows once it has loaded; a missing one falls back to
  // the default instead of leaving the desktop empty.
  let source: string | null = resolveWallpaper(id, dark).url;
  if (id.startsWith(CUSTOM_PREFIX)) {
    const picture = customItems.find((item) => `${CUSTOM_PREFIX}${item.id}` === id);
    source = picture?.url ?? (customLoaded ? resolveWallpaper(DEFAULT_WALLPAPER, dark).url : null);
  }
  const url = useDecodedImage(source);

  return (
    <div className={styles.root} aria-hidden>
      <AnimatePresence initial={false}>
        {url && (
          <motion.div
            key={url}
            className={styles.image}
            style={{ backgroundImage: `url(${url})` }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, filter: `blur(${blur}px)`, scale: blur ? 1.08 : 1 }}
            exit={{ opacity: 0, transition: { duration: 0.8, delay: 0.2 } }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          />
        )}
      </AnimatePresence>
      <motion.div
        className={styles.dim}
        animate={{ opacity: dim }}
        transition={{ duration: 0.6 }}
      />
    </div>
  );
}
