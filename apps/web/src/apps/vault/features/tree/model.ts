import { fileName, folderOf } from '../../shared/resolve';
import type { VaultFile } from '../../shared/types';

export interface FolderNode {
  rel: string;
  name: string;
}

export interface FolderContents {
  folders: FolderNode[];
  files: VaultFile[];
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** What's in each folder, sorted as a person would. */
export function buildTree(
  folders: ReadonlySet<string>,
  files: ReadonlyMap<string, VaultFile>,
): Map<string, FolderContents> {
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
    entry.folders.sort((a, b) => collator.compare(a.name, b.name));
    entry.files.sort((a, b) => collator.compare(a.name, b.name));
  }
  return tree;
}

/** Every folder above a path, for opening the tree down to it. */
export function ancestors(rel: string): string[] {
  const parts = rel.split('/');
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'));
}
