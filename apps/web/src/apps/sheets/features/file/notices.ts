import { createStore, type StoreApi } from 'zustand';

import type { SheetsStore } from '../../shared/store/store';

import type { SaveKind } from './formats';

/**
 * What File has to say in a window's message bar: Excel's "POSSIBLE DATA
 * LOSS" once a workbook was saved as text. One per window, kept beside its
 * store.
 */
export interface FileNotices {
  /** The text kind last saved as, while its bar shows. */
  dataLoss: SaveKind | null;
  saved: (lossy: SaveKind | null) => void;
  dismiss: () => void;
}

const notices = new WeakMap<SheetsStore, StoreApi<FileNotices>>();

export function fileNotices(store: SheetsStore): StoreApi<FileNotices> {
  let found = notices.get(store);
  if (!found) {
    found = createStore<FileNotices>()((set) => ({
      dataLoss: null,
      saved: (lossy) => set({ dataLoss: lossy }),
      dismiss: () => set({ dataLoss: null }),
    }));
    notices.set(store, found);
  }
  return found;
}
