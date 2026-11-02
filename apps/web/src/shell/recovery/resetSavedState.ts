import { idbStorage } from '@/lib/idb-storage';

/** What the desktop keeps between visits, none of it the user's files. */
export const SAVED_STATE_KEYS = ['nimbus.settings', 'nimbus.desktop-icons', 'nimbus.browsing'];
/** A blocked database must not hold the restart up for long, in ms. */
const RESET_PATIENCE_MS = 3000;

/** Forgets the desktop's saved state, then restarts. Files aren't touched. */
export async function resetSavedState(reload: () => void = () => window.location.reload()) {
  const removed = Promise.allSettled(SAVED_STATE_KEYS.map((key) => idbStorage.removeItem(key)));
  await Promise.race([removed, new Promise((resolve) => setTimeout(resolve, RESET_PATIENCE_MS))]);
  reload();
}
