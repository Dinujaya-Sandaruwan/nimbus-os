import { fileName, folderOf } from '../../shared/resolve';
import type { VaultFile } from '../../shared/types';

export interface FolderNode {
  rel: string;
  name: string;
}

export type TreeSort = 'name-asc' | 'name-desc' | 'modified-desc' | 'modified-asc';

export const TREE_SORTS: readonly TreeSort[] = [
  'name-asc',
  'name-desc',
  'modified-desc',
  'modified-asc',
];

export interface FolderContents {
  folders: FolderNode[];
  files: VaultFile[];
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/**
 * What's in each folder, sorted as a person would. Folders stay in name order
 * when files sort by time, as Obsidian keeps them, so they don't jump about.
 */
export function buildTree(
  folders: ReadonlySet<string>,
  files: ReadonlyMap<string, VaultFile>,
  sort: TreeSort = 'name-asc',
): Map<string, FolderContents> {
  const byName = (a: { name: string }, b: { name: string }) =>
    sort === 'name-desc' ? collator.compare(b.name, a.name) : collator.compare(a.name, b.name);
  const byFile = (a: VaultFile, b: VaultFile) => {
    if (sort === 'modified-desc') return b.mtime - a.mtime || byName(a, b);
    if (sort === 'modified-asc') return a.mtime - b.mtime || byName(a, b);
    return byName(a, b);
  };
  const tree = new Map<string, FolderContents>();
  const contents = (rel: string) => {
    let found = tree.get(rel);
    if (!found) {
      found = { folders: [], files: [] };
      tree.set(rel, found);
    }
    return found;
  };
  for (const rel of folders) {
    contents(rel);
    if (rel) contents(folderOf(rel)).folders.push({ rel, name: fileName(rel) });
  }
  for (const file of files.values()) contents(folderOf(file.rel)).files.push(file);
  for (const entry of tree.values()) {
    entry.folders.sort(byName);
    entry.files.sort(byFile);
  }
  return tree;
}

/** Every folder above a path, for opening the tree down to it. */
export function ancestors(rel: string): string[] {
  const parts = rel.split('/');
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'));
}

/** Whether something can go into a folder: not where it already is, nor inside itself. */
export const canDropInto = (rel: string, folder: string): boolean =>
  rel !== folder && !folder.startsWith(`${rel}/`) && folderOf(rel) !== folder;
