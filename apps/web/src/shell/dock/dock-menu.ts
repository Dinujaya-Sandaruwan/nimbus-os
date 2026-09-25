import { getApp } from '@/apps/registry';
import { useSettingsStore } from '@/stores/settings';
import { useWindowsStore } from '@/stores/windows';
import { activateApp, launchApp } from '@/system/launch';

import type { MenuEntry } from '../menu/types';

/** Right-click menu for an app's dock icon. */
export function dockMenu(appId: string): MenuEntry[] {
  const app = getApp(appId);
  if (!app) return [];
  const windows = useWindowsStore.getState();
  const settings = useSettingsStore.getState();
  const appWindows = Object.values(windows.windows).filter((w) => w.appId === appId);
  const pinned = settings.dockApps.includes(appId);
  const running = appWindows.length > 0;

  return [
    ...(appWindows.length
      ? [
          { type: 'header' as const, label: 'Windows' },
          ...appWindows.map((w) => ({
            label: w.title,
            checked: w.id === windows.focusedId,
            onSelect: () => windows.focus(w.id),
          })),
          { type: 'separator' as const },
        ]
      : []),
    running
      ? { label: 'New Window', disabled: app.single, onSelect: () => launchApp(appId) }
      : { label: 'Open', onSelect: () => activateApp(appId) },
    { type: 'separator' },
    {
      label: 'Options',
      submenu: [
        {
          label: 'Keep in Dock',
          checked: pinned,
          onSelect: () =>
            settings.update({
              dockApps: pinned
                ? settings.dockApps.filter((id) => id !== appId)
                : [...settings.dockApps, appId],
            }),
        },
      ],
    },
    ...(running
      ? [
          {
            label: 'Hide',
            onSelect: () => appWindows.forEach((w) => windows.minimize(w.id)),
          },
          { label: 'Quit', onSelect: () => void windows.requestCloseApp(appId) },
        ]
      : []),
  ];
}
