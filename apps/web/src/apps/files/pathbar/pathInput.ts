/** What the address bar shows and what the text typed into it means. No UI, so it can be tested. */

import { normalize } from '@/system/fs/paths';
import type { FileEntry } from '@/system/fs';

export interface Crumb {
  label: string;
  path: string;
  /** Which place the path starts from, for the first crumb's icon. */
  root?: 'home' | 'disk' | 'trash';
}

const isInside = (path: string, parent: string) =>
  path === parent || path.startsWith(parent === '/' ? '/' : `${parent}/`);

function walk(path: string, from: string): Crumb[] {
  const rest = path.slice(from.length).split('/').filter(Boolean);
  let here = from;
  return rest.map((label) => {
    here = here === '/' ? `/${label}` : `${here}/${label}`;
    return { label, path: here };
  });
}

/** The folders leading to `path`, starting from Trash, Home or the disk. */
export function crumbs(path: string, home: string, trash: string): Crumb[] {
  const target = normalize(path);
  if (isInside(target, trash)) {
    return [{ label: 'Trash', path: trash, root: 'trash' }, ...walk(target, trash)];
  }
  if (isInside(target, home)) {
    return [{ label: 'Home', path: home, root: 'home' }, ...walk(target, home)];
  }
  return [{ label: 'Pepol Disk', path: '/', root: 'disk' }, ...walk(target, '/')];
}

/** The absolute path typed text means, or null when nothing was typed. */
export function resolveTyped(text: string, current: string, home: string): string | null {
  const typed = text.trim();
  if (!typed) return null;
  if (typed === '~') return normalize(home);
  if (typed.startsWith('~/')) return normalize(`${home}/${typed.slice(2)}`);
  if (typed.startsWith('/')) return normalize(typed);
  return normalize(`${current}/${typed}`);
}

/** The folder to list for suggestions, and the start of the name being typed in it. */
export function suggestionQuery(
  text: string,
  current: string,
  home: string,
): { dir: string; prefix: string } {
  const typed = text.trimStart();
  if (typed === '~') return { dir: normalize(home), prefix: '' };
  const slash = typed.lastIndexOf('/');
  if (slash === -1) return { dir: normalize(current), prefix: typed };
  const parent = typed.slice(0, slash + 1);
  return {
    dir: resolveTyped(parent, current, home) ?? normalize(current),
    prefix: typed.slice(slash + 1),
  };
}

export const isFolder = (entry: FileEntry) =>
  entry.type === 'directory' || (entry.type === 'symlink' && entry.targetType === 'directory');

/**
 * The folders worth suggesting: names starting with what was typed first, then
 * names containing it. Hidden folders stay out until a dot has been typed.
 */
export function matchFolders(entries: readonly FileEntry[], prefix: string, limit = 8) {
  const wanted = prefix.toLowerCase();
  const rank = (name: string) => {
    const index = name.toLowerCase().indexOf(wanted);
    return index === 0 ? 0 : index > 0 ? 1 : -1;
  };
  return entries
    .filter((entry) => isFolder(entry))
    .filter((entry) => prefix.startsWith('.') || !entry.name.startsWith('.'))
    .filter((entry) => rank(entry.name) >= 0)
    .sort(
      (a, b) =>
        rank(a.name) - rank(b.name) ||
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }),
    )
    .slice(0, limit);
}

/** The text after accepting a suggestion, keeping how the user wrote the start of the path. */
export function completeTo(text: string, name: string): string {
  const typed = text.trimStart();
  if (typed === '~') return `~/${name}/`;
  return `${typed.slice(0, typed.lastIndexOf('/') + 1)}${name}/`;
}
