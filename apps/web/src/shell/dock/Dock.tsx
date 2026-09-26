import { AnimatePresence, motion, useMotionValue } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';

import { getApp, useApps } from '@/apps/registry';
import { LauncherIcon } from '@/icons/apps/LauncherIcon';
import { useSettingsStore } from '@/stores/settings';
import { runningAppIds, useWindowsStore } from '@/stores/windows';
import { activateApp, useLaunching } from '@/system/launch';

import { openContextMenu } from '../menu/context-menu';
import { usePanels } from '../panels';

import { dockMenu } from './dock-menu';

import styles from './Dock.module.css';
import { DockItem } from './DockItem';
import { DockTrash } from './DockTrash';

/** Dock entry that opens the Launcher rather than an app window. */
const LAUNCHER_ID = 'launcher';

/** Distance from the screen edge (px) that reveals an auto-hidden dock. */
const REVEAL_ZONE = 6;

export function Dock() {
  const pinned = useSettingsStore((s) => s.dockApps);
  const baseSize = useSettingsStore((s) => s.dockSize);
  const magnification = useSettingsStore((s) => s.dockMagnification);
  const magnifiedSize = useSettingsStore((s) => s.dockMagnifiedSize);
  const position = useSettingsStore((s) => s.dockPosition);
  const autohide = useSettingsStore((s) => s.dockAutohide);
  const windows = useWindowsStore((s) => s.windows);
  const fullscreen = useWindowsStore((s) =>
    Object.values(s.windows).some(
      (w) => w.mode === 'fullscreen' && !w.minimized && w.space === s.activeSpace,
    ),
  );
  const launching = useLaunching((s) => s.ids);
  const pointer = useMotionValue(Infinity);
  const vertical = position !== 'bottom';
  const [revealed, setRevealed] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const allApps = useApps();
  const running = useMemo(() => runningAppIds(windows), [windows]);
  const items = useMemo(() => {
    const pinnedApps = pinned.filter((id) => id === LAUNCHER_ID || getApp(id));
    // Apps that start elsewhere (Linux programs) show up while starting.
    const started = [...running, ...launching.filter((id) => getApp(id)?.launch)];
    const extra = [...new Set(started)].filter(
      (id) => !pinnedApps.includes(id) && getApp(id) && !getApp(id)?.hidden,
    );
    return [...pinnedApps, ...extra];
    // allApps: pinned and running apps may be added after the Dock renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinned, running, launching, allApps]);

  const hidden = (autohide || fullscreen) && !revealed;

  // Reveal the auto-hidden dock when the pointer touches its screen edge.
  useEffect(() => {
    if (!autohide && !fullscreen) return;
    const onMove = (event: PointerEvent) => {
      const { innerWidth, innerHeight } = window;
      const atEdge =
        position === 'bottom'
          ? event.clientY >= innerHeight - REVEAL_ZONE
          : position === 'left'
            ? event.clientX <= REVEAL_ZONE
            : event.clientX >= innerWidth - REVEAL_ZONE;
      const overDock = panelRef.current?.contains(event.target as Node) ?? false;
      setRevealed((current) => (atEdge || (current && overDock) ? true : overDock));
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, [autohide, fullscreen, position]);

  const offscreen = baseSize + 40;
  const hiddenOffset =
    position === 'bottom'
      ? { y: offscreen }
      : position === 'left'
        ? { x: -offscreen }
        : { x: offscreen };
  const maxSize = magnification ? Math.max(magnifiedSize, baseSize) : baseSize;
  const apps = new Map(allApps.map((app) => [app.id, app]));

  return (
    <div
      className={styles.wrap}
      data-position={position}
      style={{ '--dock-size': `${baseSize}px` } as React.CSSProperties}
    >
      <motion.div
        ref={panelRef}
        className={styles.panel}
        data-position={position}
        initial={false}
        animate={hidden ? hiddenOffset : { x: 0, y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        onPointerMove={(event) => pointer.set(vertical ? event.clientY : event.clientX)}
        onPointerLeave={() => pointer.set(Infinity)}
        role="toolbar"
        aria-label="Dock"
      >
        <AnimatePresence initial={false}>
          {items.map((id) => {
            if (id === LAUNCHER_ID) {
              return (
                <motion.div key={id} layout className={styles.slot}>
                  <DockItem
                    id={id}
                    label="Launcher"
                    icon={<LauncherIcon size={maxSize} />}
                    pointer={pointer}
                    vertical={vertical}
                    baseSize={baseSize}
                    maxSize={maxSize}
                    onClick={() => usePanels.getState().toggle('launcher')}
                  />
                </motion.div>
              );
            }
            const app = apps.get(id);
            if (!app) return null;
            const Icon = app.icon;
            return (
              <motion.div
                key={id}
                layout
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.4 }}
                className={styles.slot}
              >
                <DockItem
                  id={id}
                  label={app.name}
                  icon={<Icon size={maxSize} />}
                  pointer={pointer}
                  vertical={vertical}
                  baseSize={baseSize}
                  maxSize={maxSize}
                  running={running.includes(id)}
                  bouncing={launching.includes(id)}
                  onClick={() => activateApp(id)}
                  onContextMenu={(event) => openContextMenu(event, dockMenu(id))}
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
        <div className={styles.separator} aria-hidden />
        <DockTrash pointer={pointer} vertical={vertical} baseSize={baseSize} maxSize={maxSize} />
      </motion.div>
    </div>
  );
}
