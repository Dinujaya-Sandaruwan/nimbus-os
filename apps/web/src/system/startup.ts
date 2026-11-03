/**
 * Brings the system up: boots the Linux machine and mirrors its progress
 * into the session store that drives the boot screen.
 */
import { useSessionStore } from '@/stores/session';

import { prepareGuest } from './linux/guest-setup';
import { currentRelay } from './network/endpoints';
import { startAutosave, stopAutosave } from './persistence';
import { machine } from './vm/machine';

let started = false;
let listening = false;
let retriedWithoutResume = false;

export function startSystem(): void {
  if (started) return;
  started = true;

  if (!listening) {
    listening = true;
    machine.events.on('progress', ({ value, message }) => {
      useSessionStore.getState().setBootProgress(value, message);
    });
    machine.events.on('error', (message) => {
      useSessionStore.getState().setBootError(message);
    });
  }

  bootMachine(!retriedWithoutResume);
}

function bootMachine(resume: boolean): void {
  const session = useSessionStore.getState();
  machine.boot({ resume, network: currentRelay(), prepare: signInToGuest }).then(
    () => startAutosave(),
    async (error: unknown) => {
      // A saved session that cannot be restored must never lock the user
      // out: forget it once and start from the fresh system image.
      if (resume && (await machine.savedState().catch(() => null))) {
        retriedWithoutResume = true;
        machine.shutdown();
        await machine.clearSavedState().catch(() => undefined);
        session.setBootError(null);
        session.setBootProgress(0, 'Starting a fresh system');
        bootMachine(false);
        return;
      }
      session.setBootError(error instanceof Error ? error.message : String(error));
    },
  );
}

/** Updates the guest and names its account, before the lock screen can show the old one. */
async function signInToGuest(): Promise<void> {
  const session = useSessionStore.getState();
  const account = await prepareGuest();
  if (account) session.setUser(account.name, account.fullName);
  else if (machine.info) session.setUser(machine.info.user, session.displayName);
}

/** Starts again after a failed boot. */
export function retryStartup(): void {
  stopAutosave();
  machine.shutdown();
  started = false;
  const session = useSessionStore.getState();
  session.setBootError(null);
  session.setBootProgress(0, 'Starting');
  startSystem();
}
