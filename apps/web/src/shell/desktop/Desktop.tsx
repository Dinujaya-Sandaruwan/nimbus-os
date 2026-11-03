import { useEffect } from 'react';

import { LinuxLayer } from '@/apps/linux/LinuxLayer';
import { SaanoLayer } from '@/apps/saano/app/SaanoLayer';
import { PRODUCT_NAME, TAGLINE } from '@/components/brand/brand';
import { notify } from '@/stores/notifications';
import { useGlobalShortcuts } from '@/system/shortcut-manager';
import { settingsHydrated, useSettingsStore } from '@/stores/settings';
import { launchApp } from '@/system/launch';
import { machine } from '@/system/vm/machine';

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
  useUpdateNotice();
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
      <LinuxLayer />
      <SaanoLayer />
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

const UPDATE_NOTICE_KEY = 'nimbus.update-notice';

/**
 * A saved machine keeps the system it was created from when a newer image
 * is deployed. Says so once per image, and how to switch.
 */
function useUpdateNotice() {
  useEffect(() => {
    const info = machine.info;
    if (!info?.outdated) return;
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(UPDATE_NOTICE_KEY);
    } catch {
      // Without storage the notice may simply repeat.
    }
    if (seen === info.image) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(UPDATE_NOTICE_KEY, info.image);
      } catch {
        // See above.
      }
      notify({
        appId: 'settings',
        title: 'A newer Linux system is available',
        body: 'This machine still runs the system it started with. To switch, reset Pepol in System Settings → General. Resetting erases your files, so copy anything you need first.',
        onClick: () => launchApp('settings', { pane: 'general' }),
      });
    }, 2500);
    return () => clearTimeout(timer);
  }, []);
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
          title: `Welcome to ${PRODUCT_NAME}`,
          body: `${TAGLINE}. This desktop runs a real Alpine Linux system. Open Terminal from the dock to explore it.`,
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
