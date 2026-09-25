import { AnimatePresence, motion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import { useEffect } from 'react';

import { resolveWallpaper } from '@/assets/wallpapers';
import { getApp } from '@/apps/registry';
import { useLayoutStore } from '@/stores/layout';
import { useSettingsStore } from '@/stores/settings';
import { useWindowsStore } from '@/stores/windows';
import { useIsDark } from '@/system/theme';

import { useOverview } from './overview-store';
import styles from './Overview.module.css';
import { useOverviewLayout } from './useOverviewLayout';

/**
 * The overview backdrop, desktops bar and window labels. The windows
 * themselves are moved into place by the window manager.
 */
export function Overview() {
  const open = useOverview((s) => s.open);
  const close = useOverview((s) => s.close);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            className={styles.backdrop}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            onClick={close}
          />
          <SpacesBar key="spaces" />
          <Labels key="labels" />
        </>
      )}
    </AnimatePresence>
  );
}

function SpacesBar() {
  const spaceCount = useWindowsStore((s) => s.spaceCount);
  const activeSpace = useWindowsStore((s) => s.activeSpace);
  const windows = useWindowsStore((s) => s.windows);
  const { setActiveSpace, addSpace, removeSpace } = useWindowsStore.getState();
  const viewport = useLayoutStore((s) => s.viewport);
  const wallpaperId = useSettingsStore((s) => s.wallpaper);
  const dark = useIsDark();
  const wallpaper = resolveWallpaper(wallpaperId, dark);
  const thumbWidth = Math.min(180, Math.max(110, viewport.width / 9));
  const scale = thumbWidth / viewport.width;

  return (
    <motion.div
      className={styles.spaces}
      initial={{ opacity: 0, y: -30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -30 }}
      transition={{ type: 'spring', stiffness: 380, damping: 34 }}
    >
      {Array.from({ length: spaceCount }, (_, space) => (
        <div key={space} className={styles.spaceItem}>
          <button
            type="button"
            className={styles.thumb}
            data-space-index={space}
            data-active={space === activeSpace || undefined}
            style={{
              width: thumbWidth,
              height: thumbWidth * (viewport.height / viewport.width),
              backgroundImage: `url(${wallpaper.thumbnail})`,
            }}
            onClick={() => setActiveSpace(space)}
            aria-label={`Desktop ${space + 1}`}
          >
            {Object.values(windows)
              .filter((w) => w.space === space && !w.minimized)
              .map((w) => (
                <span
                  key={w.id}
                  className={styles.miniWindow}
                  style={{
                    left: w.bounds.x * scale,
                    top: w.bounds.y * scale,
                    width: w.bounds.width * scale,
                    height: w.bounds.height * scale,
                  }}
                />
              ))}
          </button>
          <span className={styles.spaceLabel}>Desktop {space + 1}</span>
          {spaceCount > 1 && (
            <button
              type="button"
              className={styles.remove}
              aria-label={`Remove Desktop ${space + 1}`}
              onClick={() => removeSpace(space)}
            >
              <X size={11} strokeWidth={2.6} />
            </button>
          )}
        </div>
      ))}
      {spaceCount < 9 && (
        <button type="button" className={styles.add} onClick={addSpace} aria-label="Add Desktop">
          <Plus size={20} />
        </button>
      )}
    </motion.div>
  );
}

function Labels() {
  const layout = useOverviewLayout();
  const hoveredId = useOverview((s) => s.hoveredId);
  const windows = useWindowsStore((s) => s.windows);
  return (
    <>
      {[...layout.entries()].map(([id, rect]) => {
        const entry = windows[id];
        if (!entry) return null;
        const app = getApp(entry.appId);
        return (
          <motion.div
            key={id}
            className={styles.label}
            data-hovered={hoveredId === id || undefined}
            style={{ left: rect.x + rect.width / 2, top: rect.y + rect.height + 8 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {app && <app.icon size={18} />}
            <span>{entry.title}</span>
          </motion.div>
        );
      })}
    </>
  );
}
