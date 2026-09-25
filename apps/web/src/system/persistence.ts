/**
 * Keeps the Linux machine safe across visits by saving its complete state
 * (memory, devices and every changed file) to browser storage: periodically,
 * when the tab is hidden, and before shutting down or restarting.
 */
import { machine } from './vm/machine';
import type { SavedStateInfo } from './vm/worker/types';

const AUTOSAVE_INTERVAL = 2 * 60 * 1000;

let saving: Promise<SavedStateInfo | null> | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let lastSaved: SavedStateInfo | null = null;

export function lastSavedState(): SavedStateInfo | null {
  return lastSaved;
}

/** Saves now unless a save is already running, in which case it joins it. */
export function saveMachine(): Promise<SavedStateInfo | null> {
  if (machine.status !== 'running') return Promise.resolve(null);
  saving ??= machine
    .persist()
    .then(
      (info) => {
        lastSaved = info;
        return info;
      },
      (error: unknown) => {
        console.warn('Saving the machine failed', error);
        return null;
      },
    )
    .finally(() => {
      saving = null;
    });
  return saving;
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') void saveMachine();
}

export function startAutosave(): void {
  if (timer) return;
  // A resumed machine was last saved in an earlier visit. (After a fresh
  // start, a stored state belongs to another machine and would mislead.)
  if (machine.info?.mode === 'resume') {
    void machine.call('savedStateInfo').then(
      (info) => {
        lastSaved ??= info;
      },
      () => undefined,
    );
  }
  timer = setInterval(() => void saveMachine(), AUTOSAVE_INTERVAL);
  document.addEventListener('visibilitychange', onVisibilityChange);
  // Ask the browser not to evict our storage under pressure.
  void navigator.storage.persist().catch(() => false);
}

export function stopAutosave(): void {
  if (timer) clearInterval(timer);
  timer = null;
  document.removeEventListener('visibilitychange', onVisibilityChange);
}
