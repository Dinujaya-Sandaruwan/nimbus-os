import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

interface EditorSettings {
  fontSize: number;
  wordWrap: boolean;
  minimap: boolean;
  tabSize: number;
  update: (patch: Partial<Omit<EditorSettings, 'update'>>) => void;
}

export const MIN_FONT = 9;
export const MAX_FONT = 32;

/** Editor preferences, shared by every Editor window and kept across sessions. */
export const useEditorSettings = create<EditorSettings>()(
  persist(
    (set) => ({
      fontSize: 13,
      wordWrap: false,
      minimap: true,
      tabSize: 2,
      update: (patch) => set(patch),
    }),
    {
      name: 'nimbus.editor',
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ update: _update, ...data }) => data,
    },
  ),
);
