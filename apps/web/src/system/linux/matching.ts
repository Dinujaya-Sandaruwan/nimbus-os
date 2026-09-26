/**
 * Which app an X window belongs to, so it gets that app's name and icon in
 * the Dock. X does not say which desktop entry started a program, so the
 * window's class is compared with each entry, as desktops usually do.
 */
import { programOf, type DesktopEntry } from './desktop-entry';
import type { XWindowInfo } from './protocol';

/** A program started from the Launcher, not yet matched to a window. */
export interface PendingLaunch {
  appId: string;
  at: number;
}

/** How long after starting a window is still credited to the launch. */
export const LAUNCH_WINDOW_MS = 30_000;

export function appIdFor(entry: DesktopEntry): string {
  return `linux:${entry.id}`;
}

/** The made-up app for windows of a class no installed app claims. */
export function windowAppIdFor(info: Pick<XWindowInfo, 'class' | 'instance'>): string {
  const name = (info.instance || info.class || 'window').toLowerCase();
  return `linux:wm:${name}`;
}

function entryMatches(entry: DesktopEntry, names: string[]): boolean {
  if (entry.wmClass) return names.includes(entry.wmClass.toLowerCase());
  const id = entry.id.toLowerCase();
  // Reverse-DNS ids ("org.gnome.Calculator") often end in the class name.
  const candidates = [id, id.slice(id.lastIndexOf('.') + 1), programOf(entry.exec).toLowerCase()];
  return candidates.some((candidate) => candidate && names.includes(candidate));
}

/**
 * Picks the app for a new window. `pending` lists recent launches, oldest
 * first; the one a window is credited to is removed from it.
 */
export function matchApp(
  info: Pick<XWindowInfo, 'class' | 'instance'>,
  entries: DesktopEntry[],
  pending: PendingLaunch[],
  now: number,
): string {
  const names = [info.class, info.instance].filter(Boolean).map((name) => name.toLowerCase());
  const entry = names.length ? entries.find((candidate) => entryMatches(candidate, names)) : null;
  if (entry) {
    const appId = appIdFor(entry);
    const index = pending.findIndex((launch) => launch.appId === appId);
    if (index >= 0) pending.splice(index, 1);
    return appId;
  }
  // A program whose class gives nothing away is credited to the oldest
  // recent launch.
  while (pending.length && now - (pending[0]?.at ?? 0) > LAUNCH_WINDOW_MS) pending.shift();
  const launch = pending.shift();
  return launch ? launch.appId : windowAppIdFor(info);
}
