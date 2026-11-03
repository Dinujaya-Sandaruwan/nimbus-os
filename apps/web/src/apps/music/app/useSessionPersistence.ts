/** Brings the queue back when Music opens, keeps it saved, and notes what's been played. */
import { useEffect } from 'react';

import { currentTrack, restoreQueue, usePlayerStore } from '@/stores/player';

import type { Catalogue } from '../shared/catalogue';
import { playOptions } from '../shared/playback';
import { resolveSavedQueue, savedQueueOf } from '../shared/session';
import { readSavedQueue, recordPlayed, saveQueue } from '../shared/store';

const SAVE_EVERY = 5000;

/**
 * Saving only starts after the attempt to restore, or an empty player would
 * wipe the saved queue while the library is still being read. It's outside the
 * component because React's strict mode runs effects twice.
 */
let restoreAttempted = false;

function save(): void {
  const state = usePlayerStore.getState();
  if (!restoreAttempted || state.owner !== 'music') return;
  saveQueue(savedQueueOf(state));
}

export function useSessionPersistence(catalogue: Catalogue, opening: boolean): void {
  const { loading, byPath } = catalogue;

  useEffect(() => {
    if (loading || restoreAttempted) return;
    restoreAttempted = true;
    // A file asked for, or someone else playing, comes before what was left behind.
    if (opening || currentTrack()) return;
    const saved = readSavedQueue();
    const restored = saved && resolveSavedQueue(saved, (path) => byPath.get(path));
    if (restored) restoreQueue(restored, playOptions());
  }, [loading, byPath, opening]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = usePlayerStore.subscribe((state, before) => {
      if (
        state.queue !== before.queue ||
        state.order !== before.order ||
        state.position !== before.position ||
        state.time !== before.time
      ) {
        timer ??= setTimeout(() => {
          timer = undefined;
          save();
        }, SAVE_EVERY);
      }
    });
    window.addEventListener('pagehide', save);
    return () => {
      unsubscribe();
      window.removeEventListener('pagehide', save);
      clearTimeout(timer);
      save();
      restoreAttempted = false;
    };
  }, []);

  useEffect(() => {
    let played: string | null = null;
    return usePlayerStore.subscribe((state) => {
      if (state.owner !== 'music' || state.status !== 'playing') return;
      const path = currentTrack(state)?.path ?? null;
      if (path && path !== played) recordPlayed(path);
      played = path;
    });
  }, []);
}
