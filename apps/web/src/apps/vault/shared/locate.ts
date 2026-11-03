/** Working out which vault a path belongs to, and which note in it was asked for. */
import { VAULT_MARKER } from '@/system/vaults';

import type { VaultIo } from './types';

export interface VaultLocation {
  root: string;
  /** The note asked for, by its path from the root. */
  note: string | null;
}

const parentOf = (path: string) => {
  const at = path.lastIndexOf('/');
  return at <= 0 ? '/' : path.slice(0, at);
};

/** The nearest folder at or above `folder` holding the marker, if any. */
async function findRoot(folder: string, io: Pick<VaultIo, 'stat'>): Promise<string | null> {
  for (let at = folder; ; at = parentOf(at)) {
    if (await io.stat(at === '/' ? `/${VAULT_MARKER}` : `${at}/${VAULT_MARKER}`)) return at;
    if (at === '/') return null;
  }
}

const isFolder = (entry: { type: string; targetType?: string | null }) =>
  entry.type === 'directory' || entry.targetType === 'directory';

/**
 * A folder opens as itself unless it's inside a vault. A file opens its vault
 * at that file; a file in no vault opens its folder. A missing path is taken
 * for a folder, so it can say that it's missing and notice when it appears.
 */
export async function locateVault(path: string, io: Pick<VaultIo, 'stat'>): Promise<VaultLocation> {
  const clean = path.length > 1 ? path.replace(/\/+$/, '') : path;
  const entry = await io.stat(clean);
  if (!entry) return { root: clean, note: null };
  if (isFolder(entry)) return { root: (await findRoot(clean, io)) ?? clean, note: null };
  const folder = parentOf(clean);
  const root = (await findRoot(folder, io)) ?? folder;
  return { root, note: clean.slice(root === '/' ? 1 : root.length + 1) };
}
