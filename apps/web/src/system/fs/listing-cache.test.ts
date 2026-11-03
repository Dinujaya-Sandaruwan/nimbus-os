import { beforeEach, describe, expect, it } from 'vitest';

import type { FileEntry } from '../vm/worker/types';

import { listingCache } from './listing-cache';

const entry = (id: number) => ({ id, name: `f${id}` }) as FileEntry;

describe('listingCache', () => {
  beforeEach(() => listingCache.clear());

  it('gives back what it was told, and nothing for a folder it has not seen', () => {
    const entries = [entry(1)];
    listingCache.set('/a', entries);
    expect(listingCache.get('/a')).toBe(entries);
    expect(listingCache.get('/b')).toBeNull();
  });

  it('remembers an empty folder as empty, not as unknown', () => {
    listingCache.set('/a', []);
    expect(listingCache.get('/a')).toEqual([]);
  });

  it('drops the folders used least long ago when full', () => {
    listingCache.set('/first', []);
    listingCache.set('/second', []);
    listingCache.get('/first');
    for (let n = 0; n < 199; n++) listingCache.set(`/n${n}`, []);
    expect(listingCache.has('/first')).toBe(true);
    expect(listingCache.has('/second')).toBe(false);
  });

  it('forgets a folder that changed', () => {
    listingCache.set('/a', [entry(1)]);
    listingCache.set('/b', [entry(2)]);
    listingCache.apply({ dirs: ['/a'], files: [] });
    expect(listingCache.has('/a')).toBe(false);
    expect(listingCache.has('/b')).toBe(true);
  });

  it('forgets a folder holding a file that changed', () => {
    listingCache.set('/a', [entry(1)]);
    listingCache.set('/b', [entry(2)]);
    listingCache.apply({ dirs: [], files: [2] });
    expect(listingCache.has('/a')).toBe(true);
    expect(listingCache.has('/b')).toBe(false);
  });

  it('forgets a folder and what is below it, and not its neighbours', () => {
    listingCache.set('/a', []);
    listingCache.set('/a/b', []);
    listingCache.set('/ab', []);
    listingCache.forget('/a');
    expect(listingCache.has('/a')).toBe(false);
    expect(listingCache.has('/a/b')).toBe(false);
    expect(listingCache.has('/ab')).toBe(true);
  });
});
