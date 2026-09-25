/**
 * Brings the system up: boots the Linux machine and mirrors its progress
 * into the session store that drives the boot screen.
 */
import { useSessionStore } from '@/stores/session';

import { machine } from './vm/machine';

let started = false;

export function startSystem(): void {
  if (started) return;
  started = true;
  const session = useSessionStore.getState();

  machine.events.on('progress', ({ value, message }) => {
    session.setBootProgress(value, message);
  });
  machine.events.on('error', (message) => {
    session.setBootError(message);
  });

  machine.boot().then(
    () => {
      const info = machine.info;
      if (info) session.setUser(info.user, useSessionStore.getState().displayName);
    },
    (error: unknown) => {
      session.setBootError(error instanceof Error ? error.message : String(error));
    },
  );
}

/** Starts again after a failed boot. */
export function retryStartup(): void {
  machine.shutdown();
  started = false;
  const session = useSessionStore.getState();
  session.setBootError(null);
  session.setBootProgress(0, 'Starting');
  startSystem();
}
