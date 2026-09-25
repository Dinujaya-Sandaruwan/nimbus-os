/** Unix permission checks for showing what the user may do with a file. */
import type { FileEntry } from './index';

interface Who {
  uid: number;
  gids: number[];
}

function allowed(entry: Pick<FileEntry, 'mode' | 'uid' | 'gid'>, who: Who, bit: number): boolean {
  if (who.uid === 0) return true;
  if (entry.uid === who.uid) return (entry.mode & (bit << 6)) !== 0;
  if (who.gids.includes(entry.gid)) return (entry.mode & (bit << 3)) !== 0;
  return (entry.mode & bit) !== 0;
}

export function canRead(entry: Pick<FileEntry, 'mode' | 'uid' | 'gid'>, who: Who): boolean {
  return allowed(entry, who, 0o4);
}

export function canWrite(entry: Pick<FileEntry, 'mode' | 'uid' | 'gid'>, who: Who): boolean {
  return allowed(entry, who, 0o2);
}
