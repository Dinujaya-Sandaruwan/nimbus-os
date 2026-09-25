import { useEffect } from 'react';

import { notify } from '@/stores/notifications';
import { useGlobalShortcuts } from '@/system/shortcut-manager';
import { settingsHydrated, useSettingsStore } from '@/stores/settings';
import { launchApp } from '@/system/launch';

import { ControlCenter } from '../control-center/ControlCenter';
import { DialogLayer } from '../dialogs/DialogLayer';
import { FileDialogLayer } from '../dialogs/FileDialog';
import { Dock } from '../dock/Dock';
import { warmUpCapture } from '../genie/capture';
import { Launcher } from '../launcher/Launcher';
import { ContextMenuLayer } from '../menu/ContextMenuLayer';
import { MenuBar } from '../menubar/MenuBar';
import { Banners } from '../notifications/Banners';
import { NotificationCenter } from '../notifications/NotificationCenter';
import { Overview } from '../overview/Overview';
import { SearchPanel } from '../search/SearchPanel';
import { SpaceHud } from '../spaces/SpaceHud';
import { WindowManager } from '../window/WindowManager';

import styles from './Desktop.module.css';
import { DesktopIcons } from './DesktopIcons';
import { Wallpaper } from './Wallpaper';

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
      <DesktopIcons />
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
      <FileDialogLayer />
      <DialogLayer />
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
