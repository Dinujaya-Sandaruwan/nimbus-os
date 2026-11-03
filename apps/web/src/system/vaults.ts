/** Telling folders that are vaults of notes from ordinary ones, for Files and Vault. */
import { fs } from './fs';
import { listingCache } from './fs/listing-cache';
import { join, normalize } from './fs/paths';

/** The settings folder that makes a folder a vault, the name other note apps already use. */
export const VAULT_MARKER = '.obsidian';

/** Whether a folder is known to be a vault from the listings already seen, so without waiting. */
export function knownVault(path: string): boolean {
  return listingCache.get(normalize(path))?.some((entry) => entry.name === VAULT_MARKER) ?? false;
}

/** Whether a folder is a vault. An answer that can't be had counts as no: it opens as a folder. */
export async function isVaultFolder(path: string): Promise<boolean> {
  if (knownVault(path)) return true;
  const marker = await fs.stat(join(normalize(path), VAULT_MARKER)).catch(() => null);
  return marker !== null;
}
