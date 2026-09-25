import { getApp } from '@/apps/registry';

/** Name shown on a notification: the sending app, or "Nimbus" for the system. */
export function appName(appId: string): string {
  const app = getApp(appId);
  return app && !app.hidden ? app.name : 'Nimbus';
}
