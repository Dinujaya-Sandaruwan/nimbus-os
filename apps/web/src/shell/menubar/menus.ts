import { getApp } from '@/apps/registry';
import { useSessionStore } from '@/stores/session';
import { useWindowsStore, type WindowEntry } from '@/stores/windows';
import { launchApp } from '@/system/launch';
import { lockScreen, logOut, restart, shutDown } from '@/system/power';
import { useSettingsStore } from '@/stores/settings';
import { shortcutLabel as baseLabel, type ShortcutAction } from '@/system/shortcuts';

import type { MenuEntry } from '../menu/types';

import type { MenuBarMenu } from './app-menus';

const available = (appId: string) => getApp(appId) !== undefined;

const shortcutLabel = (action: ShortcutAction) =>
  baseLabel(action, useSettingsStore.getState().shortcuts);

/** The menu behind the logo at the left of the menu bar. */
export function systemMenu(focused: WindowEntry | null): MenuEntry[] {
  const user = useSessionStore.getState().displayName;
  const focusedApp = focused ? getApp(focused.appId) : undefined;
  return [
    { label: 'About Pepol', onSelect: () => launchApp('about') },
    { type: 'separator' },
    {
      label: 'Settings…',
      shortcut: shortcutLabel('settings'),
      disabled: !available('settings'),
      onSelect: () => launchApp('settings'),
    },
    {
      label: 'App Center…',
      disabled: !available('appcenter'),
      onSelect: () => launchApp('appcenter'),
    },
    { type: 'separator' },
    {
      label: focusedApp ? `Force Quit ${focusedApp.name}` : 'Force Quit…',
      disabled: !focusedApp,
      onSelect: () => focused && void useWindowsStore.getState().requestCloseApp(focused.appId),
    },
    { type: 'separator' },
    { label: 'Restart…', onSelect: () => void restart() },
    { label: 'Shut Down…', onSelect: () => void shutDown() },
    { type: 'separator' },
    { label: 'Lock Screen', shortcut: shortcutLabel('lockScreen'), onSelect: lockScreen },
    { label: `Log Out ${user}…`, onSelect: () => void logOut() },
  ];
}

function editCommand(command: 'undo' | 'redo' | 'cut' | 'copy' | 'selectAll') {
  return () => {
    // execCommand is deprecated but remains the only way to drive the
    // focused editable element's native undo stack and clipboard actions.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    document.execCommand(command);
  };
}

async function paste() {
  const text = await navigator.clipboard.readText().catch(() => '');
  const target = document.activeElement;
  if (text && target instanceof HTMLElement) {
    target.dispatchEvent(
      new ClipboardEvent('paste', {
        clipboardData: dataTransfer(text),
        bubbles: true,
        cancelable: true,
      }),
    );
  }
}

function dataTransfer(text: string): DataTransfer {
  const data = new DataTransfer();
  data.setData('text/plain', text);
  return data;
}

/** Default menus for the focused app (or the desktop when none). */
export function defaultMenus(focused: WindowEntry | null): MenuBarMenu[] {
  const windows = useWindowsStore.getState();
  const app = focused ? getApp(focused.appId) : undefined;
  const name = app?.name ?? 'Desktop';
  const appWindows = focused
    ? Object.values(windows.windows).filter((w) => w.appId === focused.appId)
    : [];

  const appMenu: MenuBarMenu = {
    label: name,
    entries: [
      {
        label: app ? `About ${name}` : 'About Pepol',
        onSelect: () => launchApp('about', { app: focused?.appId }),
      },
      { type: 'separator' },
      {
        label: `Hide ${name}`,
        disabled: !focused,
        onSelect: () => appWindows.forEach((w) => windows.minimize(w.id)),
      },
      { type: 'separator' },
      {
        label: `Quit ${name}`,
        shortcut: shortcutLabel('quitApp'),
        disabled: !focused,
        onSelect: () => focused && windows.closeApp(focused.appId),
      },
    ],
  };

  const file: MenuBarMenu = {
    label: 'File',
    entries: [
      {
        label: 'New Window',
        shortcut: shortcutLabel('newWindow'),
        disabled: !focused || app?.single,
        onSelect: () => focused && launchApp(focused.appId),
      },
      { type: 'separator' },
      {
        label: 'Close Window',
        shortcut: shortcutLabel('closeWindow'),
        disabled: !focused,
        onSelect: () => focused && void windows.requestClose(focused.id),
      },
    ],
  };

  const edit: MenuBarMenu = {
    label: 'Edit',
    entries: [
      { label: 'Undo', onSelect: editCommand('undo') },
      { label: 'Redo', onSelect: editCommand('redo') },
      { type: 'separator' },
      { label: 'Cut', onSelect: editCommand('cut') },
      { label: 'Copy', onSelect: editCommand('copy') },
      { label: 'Paste', onSelect: () => void paste() },
      { label: 'Select All', onSelect: editCommand('selectAll') },
    ],
  };

  const view: MenuBarMenu = {
    label: 'View',
    entries: [
      {
        label: focused?.mode === 'fullscreen' ? 'Exit Full Screen' : 'Enter Full Screen',
        shortcut: shortcutLabel('toggleFullscreen'),
        disabled: !focused?.resizable,
        onSelect: () => focused && windows.toggleFullscreen(focused.id),
      },
    ],
  };

  const spaceEntries: MenuEntry[] = Array.from({ length: windows.spaceCount }, (_, space) => ({
    label: `Desktop ${space + 1}`,
    checked: focused?.space === space,
    onSelect: () => focused && windows.moveToSpace(focused.id, space),
  }));

  const windowMenu: MenuBarMenu = {
    label: 'Window',
    entries: [
      {
        label: 'Minimize',
        shortcut: shortcutLabel('minimize'),
        disabled: !focused,
        onSelect: () => focused && windows.minimize(focused.id),
      },
      {
        label: 'Zoom',
        shortcut: shortcutLabel('toggleMaximize'),
        disabled: !focused?.resizable,
        onSelect: () => focused && windows.toggleMaximize(focused.id),
      },
      { type: 'separator' },
      { label: 'Move to', disabled: !focused || windows.spaceCount < 2, submenu: spaceEntries },
      {
        label: 'Bring All to Front',
        disabled: appWindows.length === 0,
        onSelect: () => appWindows.forEach((w) => windows.focus(w.id)),
      },
      ...(appWindows.length ? [{ type: 'separator' } as const] : []),
      ...appWindows.map((w) => ({
        label: w.title,
        checked: w.id === focused?.id,
        onSelect: () => windows.focus(w.id),
      })),
    ],
  };

  const help: MenuBarMenu = {
    label: 'Help',
    entries: [
      { label: 'Pepol Help', disabled: true },
      {
        label: 'Keyboard Shortcuts',
        disabled: !available('settings'),
        onSelect: () => launchApp('settings', { pane: 'keyboard' }),
      },
    ],
  };

  return [appMenu, file, edit, view, windowMenu, help];
}
