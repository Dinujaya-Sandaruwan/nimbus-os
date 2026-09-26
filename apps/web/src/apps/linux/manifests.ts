/**
 * Installed Linux programs as Nimbus apps: one per desktop entry, listed in
 * the Launcher, and one per unknown window class, shown in the Dock while
 * its windows are open.
 */
import { createElement, type ComponentType } from 'react';

import { setDynamicApps } from '@/apps/registry';
import type { AppManifest } from '@/apps/types';
import type { IconProps } from '@/icons/AppIcon';
import type { DesktopEntry } from '@/system/linux/desktop-entry';
import { appIdFor } from '@/system/linux/matching';
import { launchEntry } from '@/system/linux/programs';
import { useLinuxStore, type WindowApp } from '@/system/linux/store';

import { LinuxIcon } from './LinuxIcon';

const load = () => import('./LinuxApp');
/** Linux windows take the size their program asks for. */
const WINDOW = { width: 640, height: 480, minWidth: 120, minHeight: 60 };

/** Icon components by app id, kept so the Dock does not remount them. */
const icons = new Map<string, ComponentType<IconProps>>();

function iconFor(appId: string, entryId: string | null, name: string): ComponentType<IconProps> {
  const key = `${appId}\n${name}`;
  let icon = icons.get(key);
  if (!icon) {
    icon = (props: IconProps) => createElement(LinuxIcon, { ...props, appId, entryId, name });
    icons.set(key, icon);
  }
  return icon;
}

function entryManifest(entry: DesktopEntry): AppManifest {
  const id = appIdFor(entry);
  return {
    id,
    name: entry.name,
    icon: iconFor(id, entry.id, entry.name),
    description: entry.comment ?? entry.genericName ?? 'A Linux app',
    keywords: [...entry.keywords, ...(entry.genericName ? [entry.genericName] : []), 'linux'],
    load,
    window: WINDOW,
    launch: () => void launchEntry(entry),
  };
}

function windowManifest(app: WindowApp): AppManifest {
  return {
    id: app.id,
    name: app.name,
    icon: iconFor(app.id, null, app.name),
    description: 'A Linux app',
    load,
    window: WINDOW,
    unlisted: true,
    launch: () => undefined,
  };
}

let registered = false;

/** Keeps the app list in step with the installed programs. Call once. */
export function registerLinuxApps(): void {
  if (registered) return;
  registered = true;
  // Synchronous on every change, so an app exists before its window opens.
  useLinuxStore.subscribe((state, previous) => {
    if (state.entries !== previous.entries) {
      setDynamicApps('linux', state.entries.map(entryManifest));
    }
    if (state.windowApps !== previous.windowApps) {
      setDynamicApps('linux-windows', Object.values(state.windowApps).map(windowManifest));
    }
  });
}
