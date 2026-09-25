import type { FileEntry } from '@/system/fs';
import { typeOfEntry } from '@/system/fs/types';

export type SortKey = 'name' | 'modified' | 'size' | 'kind';

export interface SortOrder {
  key: SortKey;
  direction: 1 | -1;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Folders first, then by the chosen column with a natural name order. */
export function sortEntries(entries: FileEntry[], order: SortOrder): FileEntry[] {
  const isFolder = (e: FileEntry) => typeOfEntry(e).category === 'folder';
  return [...entries].sort((a, b) => {
    const folders = Number(isFolder(b)) - Number(isFolder(a));
    if (folders !== 0 && order.key !== 'modified') return folders;
    let result = 0;
    switch (order.key) {
      case 'modified':
        result = a.mtime - b.mtime;
        break;
      case 'size':
        result = a.size - b.size;
        break;
      case 'kind':
        result = collator.compare(typeOfEntry(a).kind, typeOfEntry(b).kind);
        break;
      case 'name':
        break;
    }
    return (result || collator.compare(a.name, b.name)) * order.direction;
  });
}
