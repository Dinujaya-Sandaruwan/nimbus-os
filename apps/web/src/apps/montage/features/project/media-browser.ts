/** What the Media Browser lists in a folder: subfolders, then media files, by name. */
import { fs } from '@/system/fs';
import { dirname } from '@/system/fs/paths';

import { isImportable } from '../../shared/media/probe';
import type { Project } from '../../shared/model/types';
import { lastMediaFolder } from './relink';

export interface BrowsableEntry {
  name: string;
  path: string;
  folder: boolean;
  size: number;
}

export function browsable<T extends { name: string; path: string; size: number }>(
  entries: readonly T[],
  isFolder: (entry: T) => boolean,
): BrowsableEntry[] {
  return entries
    .filter((entry) => !entry.name.startsWith('.'))
    .map((entry) => ({
      name: entry.name,
      path: entry.path,
      size: entry.size,
      folder: isFolder(entry),
    }))
    .filter((entry) => entry.folder || isImportable(entry.name))
    .sort(
      (a, b) =>
        Number(b.folder) - Number(a.folder) ||
        a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
}

/** One folder up, or null at the top of the file system. */
export function parentFolder(folder: string): string | null {
  return folder === '/' ? null : dirname(folder);
}

/** Where the browser starts: beside the last import, else the Videos folder, else home. */
export async function startFolder(project: Project): Promise<string> {
  const exists = async (path: string) => Boolean(await fs.stat(path).catch(() => null));
  const last = lastMediaFolder(project);
  if (last && (await exists(last))) return last;
  const videos = `${fs.home()}/Videos`;
  return (await exists(videos)) ? videos : fs.home();
}
