/** What the folder browser shows of a place on the disk. */
import { basename } from '@/system/fs/paths';

import type { IoEntry } from '../../shared/types';

export interface Folder {
  name: string;
  path: string;
}

export interface Crumb {
  label: string;
  path: string;
}

const isFolder = (entry: IoEntry) => entry.type === 'directory' || entry.targetType === 'directory';

/** The folders to offer, by name. Hidden ones stay hidden, as they do in Files. */
export function subfolders(entries: readonly IoEntry[]): Folder[] {
  return entries
    .filter((entry) => isFolder(entry) && !entry.name.startsWith('.'))
    .map(({ name, path }) => ({ name, path }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** The way to a folder, starting at Home when it's inside Home. */
export function crumbsOf(path: string, home: string): Crumb[] {
  const parts = path.split('/').filter(Boolean);
  const all = [
    { label: 'Pepol Disk', path: '/' },
    ...parts.map((part, index) => ({
      label: part,
      path: `/${parts.slice(0, index + 1).join('/')}`,
    })),
  ];
  const homeAt = all.findIndex((crumb) => crumb.path === home);
  if (homeAt === -1) return all;
  return all
    .slice(homeAt)
    .map((crumb) => (crumb.path === home ? { ...crumb, label: 'Home' } : crumb));
}

/** A folder's name for showing, which the top of the disk doesn't have. */
export const folderName = (path: string) => (path === '/' ? 'Pepol Disk' : basename(path));
