import { del, get, set } from 'idb-keyval';
import type { StateStorage } from 'zustand/middleware';

/**
 * Zustand persistence backed by IndexedDB. Unlike localStorage it is not
 * limited to a few megabytes and does not block the main thread.
 */
export const idbStorage: StateStorage = {
  async getItem(name) {
    return (await get<string>(name)) ?? null;
  },
  async setItem(name, value) {
    await set(name, value);
  },
  async removeItem(name) {
    await del(name);
  },
};
