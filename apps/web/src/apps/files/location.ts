import { basename, dirname } from '@/system/fs/paths';

/**
 * Where a search result lives, told from the folder that was searched: `src/app` for something
 * deeper down, or the folder's own name for something directly in it.
 */
export function whereIn(path: string, root: string): string {
  const folder = dirname(path);
  if (folder === root) return basename(root) || '/';
  const inside = root === '/' ? '/' : `${root}/`;
  return folder.startsWith(inside) ? folder.slice(inside.length) : folder;
}
