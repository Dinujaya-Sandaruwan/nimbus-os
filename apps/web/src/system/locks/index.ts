/**
 * Password-protected folders. A folder stays shut in two ways: Files asks for the
 * password, and the guest hands the folder to root so that no other app gets in.
 * Unlocking lasts until the page reloads, the user logs out, or they lock it again.
 *
 * This keeps people at this desktop out of these folders; docs/deploy.md says
 * what it can't do, such as stopping someone who can run sudo.
 */
import { create } from 'zustand';

import { useSessionStore } from '@/stores/session';

import { listingCache } from '../fs/listing-cache';
import { machine } from '../vm/machine';

import {
  holdsLocked,
  isLockedRoot,
  lockedFolders,
  lockedRootOf,
  lockScript,
  unlockScript,
} from './folders';
import { verifyPassword } from './verify';

export { holdsLocked, isLockedRoot, lockedRootOf } from './folders';

interface LocksState {
  unlocked: ReadonlySet<string>;
}

export const useLocks = create<LocksState>()(() => ({ unlocked: new Set<string>() }));

function setUnlocked(root: string, open: boolean): void {
  useLocks.setState(({ unlocked }) => {
    const next = new Set(unlocked);
    if (open) next.add(root);
    else next.delete(root);
    return { unlocked: next };
  });
}

/** Whether a path is in a protected folder that hasn't been opened with the password. */
export function isShut(path: string, home: string, unlocked = useLocks.getState().unlocked) {
  const root = lockedRootOf(path, home);
  return root !== null && !unlocked.has(root);
}

/**
 * Why an item can't be moved, renamed, copied or deleted, or null if it can. A
 * protected folder must stay where the list says, or it would slip out of the
 * lock; the same goes for a folder holding one.
 */
export function whyProtected(path: string, home: string): string | null {
  if (isLockedRoot(path, home)) return 'This folder is password protected.';
  if (holdsLocked(path, home)) return 'This folder has password protected folders inside it.';
  if (isShut(path, home)) return 'This is in a password protected folder.';
  return null;
}

/** False until a password has been set in the environment file. */
export const canUnlockFolders = (): boolean => __LOCK_VERIFIER__ !== null;

export type UnlockResult = 'unlocked' | 'wrong' | 'no-password' | 'failed';

const WRONG_PASSWORD_PAUSE_MS = 600;

export async function unlockFolder(root: string, password: string): Promise<UnlockResult> {
  if (!__LOCK_VERIFIER__) return 'no-password';
  let right: boolean;
  try {
    right = await verifyPassword(password, __LOCK_VERIFIER__);
  } catch {
    return 'failed';
  }
  if (!right) {
    await new Promise((resolve) => setTimeout(resolve, WRONG_PASSWORD_PAUSE_MS));
    return 'wrong';
  }
  const { uid, gids } = useSessionStore.getState();
  try {
    // The guest first: the folder is only shown as open once it really is.
    const { code } = await machine.agent.exec(unlockScript(root, uid, gids[0] ?? uid));
    if (code !== 0) return 'failed';
  } catch {
    return 'failed';
  }
  listingCache.forget(root);
  setUnlocked(root, true);
  return 'unlocked';
}

export async function lockFolder(root: string): Promise<void> {
  // Shut in the desktop first, so that nothing gets drawn from it meanwhile.
  setUnlocked(root, false);
  listingCache.forget(root);
  await machine.agent.exec(lockScript([root]));
}

/** Shuts every protected folder that isn't open now, such as ones a pack just added. */
export async function enforceLocks(home: string): Promise<void> {
  const { unlocked } = useLocks.getState();
  await machine.agent.exec(lockScript(lockedFolders(home).filter((root) => !unlocked.has(root))));
}

// Unlocking lasts for one session. A reload is covered by the machine's start.
useSessionStore.subscribe((session, before) => {
  if (session.phase === before.phase || session.phase !== 'login') return;
  const { unlocked } = useLocks.getState();
  for (const root of unlocked) void lockFolder(root);
});
