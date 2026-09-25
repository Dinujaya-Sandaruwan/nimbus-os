import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

import { SettingsIcon } from '@/icons/apps/SettingsIcon';
import { TerminalIcon } from '@/icons/apps/TerminalIcon';

import type { AppManifest, AppProps } from './types';

/** Every app that ships with Nimbus. */
export const APPS: AppManifest[] = [
  {
    id: 'terminal',
    name: 'Terminal',
    icon: TerminalIcon,
    description: 'A shell in the Linux system',
    keywords: ['shell', 'console', 'command line', 'bash', 'ash'],
    load: () => import('./terminal/TerminalApp'),
    window: { width: 720, height: 460, minWidth: 360, minHeight: 200 },
  },
  {
    id: 'about',
    name: 'About Nimbus',
    icon: SettingsIcon,
    description: 'About this system',
    load: () => import('./about/AboutApp'),
    window: { width: 320, height: 400, resizable: false, titlebar: 'overlay' },
    single: true,
    hidden: true,
  },
];

const byId = new Map(APPS.map((app) => [app.id, app]));

export function getApp(id: string): AppManifest | undefined {
  return byId.get(id);
}

/** Lazily loaded app components, created once so React keeps their state. */
const components = new Map<string, LazyExoticComponent<ComponentType<AppProps>>>(
  APPS.map((app) => [app.id, lazy(app.load)]),
);

export function getAppComponent(id: string) {
  return components.get(id);
}
