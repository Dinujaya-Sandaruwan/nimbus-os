import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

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
