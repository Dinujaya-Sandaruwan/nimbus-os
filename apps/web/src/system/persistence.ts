/**
 * Keeps the Linux machine safe across visits by saving its complete state
 * (memory, devices and every changed file) to browser storage: soon after any
 * file changes, periodically, when the tab is hidden, and before shutting down
 * or restarting.
 */
import { machine } from './vm/machine';
import type { SavedStateInfo } from './vm/worker/types';

const AUTOSAVE_INTERVAL = 2 * 60 * 1000;
/** How long after a file changes the machine is saved, in ms, so a burst of writes is one save. */
const CHANGE_SETTLE_MS = 1500;
/** Least time between saves prompted by file changes, in ms: each takes a core about 5 s. */
const CHANGE_GAP_MS = 15_000;

let saving: Promise<SavedStateInfo | null> | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let lastSaved: SavedStateInfo | null = null;

let changeTimer: ReturnType<typeof setTimeout> | null = null;
let stopWatchingFiles: (() => void) | null = null;
let lastSaveEndedAt = 0;
/** Counts file changes; `changesSaved` is how many of them the last finished save holds. */
let changes = 0;
let changesSaved = 0;

export function lastSavedState(): SavedStateInfo | null {
  return lastSaved;
}

/** Whether a file has changed that closing the tab now would lose. */
export function hasUnsavedFiles(): boolean {
  return machine.status === 'running' && changes !== changesSaved;
}

/** Saves now unless a save is already running, in which case it joins it. */
export function saveMachine(): Promise<SavedStateInfo | null> {
  if (machine.status !== 'running') return Promise.resolve(null);
  // Only what changed before the snapshot is in it.
  const holds = changes;
  saving ??= machine
    .persist()
    .then(
      (info) => {
        lastSaved = info;
        changesSaved = holds;
        return info;
      },
      (error: unknown) => {
        console.warn('Saving the machine failed', error);
        return null;
      },
    )
    .finally(() => {
      saving = null;
      lastSaveEndedAt = Date.now();
    });
  return saving;
}

function scheduleChangeSave(): void {
  if (changeTimer) return;
  const wait = Math.max(CHANGE_SETTLE_MS, lastSaveEndedAt + CHANGE_GAP_MS - Date.now());
  changeTimer = setTimeout(() => void saveChanges(), wait);
}

async function saveChanges(): Promise<void> {
  changeTimer = null;
  // A save already under way may have taken its snapshot before the change.
  await saving;
  await saveMachine();
  // More changes arrived meanwhile, or the save failed.
  if (stopWatchingFiles && hasUnsavedFiles()) scheduleChangeSave();
}

function onFilesChanged(): void {
  changes += 1;
  scheduleChangeSave();
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') void saveMachine();
}

/** A closing tab ends the save with it, so ask first when that would lose a file. */
function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (hasUnsavedFiles()) event.preventDefault();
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
  stopWatchingFiles = machine.events.on('fs', onFilesChanged);
  window.addEventListener('beforeunload', onBeforeUnload);
  // Ask the browser not to evict our storage under pressure.
  void navigator.storage.persist().catch(() => false);
}

export function stopAutosave(): void {
  if (timer) clearInterval(timer);
  timer = null;
  if (changeTimer) clearTimeout(changeTimer);
  changeTimer = null;
  stopWatchingFiles?.();
  stopWatchingFiles = null;
  document.removeEventListener('visibilitychange', onVisibilityChange);
  window.removeEventListener('beforeunload', onBeforeUnload);
}
