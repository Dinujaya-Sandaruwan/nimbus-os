import { useEffect } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';
import { useSessionStore } from '@/stores/session';
import { fs } from '@/system/fs';
import { canWrite } from '@/system/fs/access';

import { isDirty } from '../../shared/editor/store';

import { isWordFile } from './io';
import { writeNow, type FileContext } from './save';

/**
 * The title bar's AutoSave switch: while it's on, a document that has a
 * place on disk is written a few seconds after each pause in the editing.
 * It starts off, since it overwrites the file without asking.
 */

/** How long after the last edit it saves. */
export const AUTO_SAVE_DELAY = 4000;

interface AutoSavePrefs {
  on: boolean;
  set: (on: boolean) => void;
}

export const useAutoSavePrefs = create<AutoSavePrefs>()(
  persist(
    (set) => ({
      on: false,
      set: (on) => set({ on }),
    }),
    {
      name: 'nimbus-writer-autosave',
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ on }) => ({ on }),
    },
  ),
);

/** Writes the document if there's a file to write it to and the person isn't mid-word. */
export async function autoSaveNow(ctx: FileContext): Promise<void> {
  const state = ctx.store.getState();
  const { path, busy, view } = state;
  if (!isDirty(state) || busy || view?.composing || !path || !isWordFile(path)) return;
  const entry = await fs.stat(path).catch(() => null);
  if (entry && !canWrite(entry, useSessionStore.getState())) return;
  // It has said why; asking again at every pause would be worse than stopping.
  if (!(await writeNow(ctx, path))) useAutoSavePrefs.getState().set(false);
}

/** Runs AutoSave for a window, for as long as the switch is on. */
export function useAutoSave(ctx: FileContext): void {
  const on = useAutoSavePrefs((prefs) => prefs.on);
  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void autoSaveNow(ctx), AUTO_SAVE_DELAY);
    };
    if (isDirty(ctx.store.getState())) arm();
    const stop = ctx.store.subscribe((state, previous) => {
      if (state.editor.doc !== previous.editor.doc && isDirty(state)) arm();
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [on, ctx]);
}
