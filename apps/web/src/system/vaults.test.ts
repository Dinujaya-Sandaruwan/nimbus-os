import { afterEach, describe, expect, it, vi } from 'vitest';

import { fs, type FileEntry } from './fs';
import { listingCache } from './fs/listing-cache';
import { isVaultFolder, knownVault } from './vaults';

const entry = (name: string) => ({ name, type: 'directory', id: 1 }) as unknown as FileEntry;

afterEach(() => {
  listingCache.clear();
});

describe('knownVault', () => {
  it('goes by the listing already seen', () => {
    listingCache.set('/n/Notes', [entry('.obsidian'), entry('Daily')]);
    listingCache.set('/n/Plain', [entry('Daily')]);
    expect(knownVault('/n/Notes')).toBe(true);
    expect(knownVault('/n/Notes/')).toBe(true);
    expect(knownVault('/n/Plain')).toBe(false);
    expect(knownVault('/n/Unseen')).toBe(false);
  });
});

describe('isVaultFolder', () => {
  it('asks only when the listings don’t already say so', async () => {
    const stat = vi.spyOn(fs, 'stat').mockResolvedValue(null);
    listingCache.set('/n/Notes', [entry('.obsidian')]);
    expect(await isVaultFolder('/n/Notes')).toBe(true);
    expect(stat).not.toHaveBeenCalled();

    expect(await isVaultFolder('/n/Unseen')).toBe(false);
    expect(stat).toHaveBeenCalledWith('/n/Unseen/.obsidian');

    stat.mockResolvedValue(entry('.obsidian'));
    expect(await isVaultFolder('/n/Other')).toBe(true);
  });

  it('takes a failure to mean an ordinary folder', async () => {
    vi.spyOn(fs, 'stat').mockRejectedValue(new Error('no machine'));
    expect(await isVaultFolder('/n/Broken')).toBe(false);
  });
});
