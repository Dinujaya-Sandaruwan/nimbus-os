import { SquareTerminal, Image as ImageIcon } from 'lucide-react';

import { useEffect } from 'react';

import { getApp } from '@/apps/registry';
import { notify } from '@/stores/notifications';
import { useGlobalShortcuts } from '@/system/shortcut-manager';
import { settingsHydrated, useSettingsStore } from '@/stores/settings';
import { launchApp } from '@/system/launch';

import { ControlCenter } from '../control-center/ControlCenter';
import { Dock } from '../dock/Dock';
import { warmUpCapture } from '../genie/capture';
import { openContextMenu } from '../menu/context-menu';
import { Launcher } from '../launcher/Launcher';
import { ContextMenuLayer } from '../menu/ContextMenuLayer';
import type { MenuEntry } from '../menu/types';
import { MenuBar } from '../menubar/MenuBar';
import { Banners } from '../notifications/Banners';
import { NotificationCenter } from '../notifications/NotificationCenter';
import { Overview } from '../overview/Overview';
import { SearchPanel } from '../search/SearchPanel';
import { SpaceHud } from '../spaces/SpaceHud';
import { WindowManager } from '../window/WindowManager';

import styles from './Desktop.module.css';
import { Wallpaper } from './Wallpaper';

function desktopMenu(): MenuEntry[] {
  return [
    {
      label: 'New Terminal Window',
      icon: <SquareTerminal size={14} />,
      onSelect: () => launchApp('terminal'),
    },
    { type: 'separator' },
    {
      label: 'Change Wallpaper…',
      icon: <ImageIcon size={14} />,
      disabled: !getApp('settings'),
      onSelect: () => launchApp('settings', { pane: 'wallpaper' }),
    },
  ];
}

/** The desktop: wallpaper, windows, menu bar, dock and shared overlays. */
export function Desktop() {
  useWelcome();
  useGlobalShortcuts();
  useEffect(() => {
    const idle = window.requestIdleCallback(() => warmUpCapture(document.body), { timeout: 4000 });
    return () => window.cancelIdleCallback(idle);
  }, []);
  return (
    <div className={styles.desktop}>
      <Wallpaper />
      <div
        className={styles.surface}
        onContextMenu={(event) => openContextMenu(event, desktopMenu())}
      />
      <Overview />
      <WindowManager />
      <Launcher />
      <Dock />
      <MenuBar />
      <ControlCenter />
      <NotificationCenter />
      <Banners />
      <SpaceHud />
      <SearchPanel />
      <ContextMenuLayer />
    </div>
  );
}

/** Greets the user with a notification on their very first login. */
function useWelcome() {
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void settingsHydrated().then(() => {
        const settings = useSettingsStore.getState();
        if (cancelled || settings.welcomed) return;
        settings.update({ welcomed: true });
        notify({
          appId: 'system',
          title: 'Welcome to Nimbus',
          body: 'This desktop runs a real Alpine Linux system. Open Terminal from the dock to explore it.',
          onClick: () => launchApp('terminal'),
        });
      });
    }, 1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);
}
