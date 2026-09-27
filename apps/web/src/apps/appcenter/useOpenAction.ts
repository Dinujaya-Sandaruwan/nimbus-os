import { getApp, useApps } from '@/apps/registry';
import { launchApp } from '@/system/launch';

import type { Listing } from './model';

export interface OpenAction {
  /** Shown as the button's tooltip. */
  title: string;
  open: () => void;
}

/**
 * How to open an installed package: in a window of its own when it has a
 * Linux app Nimbus knows about, otherwise its command in Terminal.
 */
export function useOpenAction(listing: Listing): OpenAction | null {
  // Linux apps turn up once the installed programs have been scanned.
  useApps();
  const app = listing.apps.map((id) => getApp(id)).find((found) => found !== undefined);
  if (app) return { title: `Open ${app.name}`, open: () => launchApp(app.id) };
  const command = listing.command;
  if (!command) return null;
  return { title: `Run ${command} in Terminal`, open: () => launchApp('terminal', { command }) };
}
