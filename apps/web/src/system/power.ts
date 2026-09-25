/**
 * Shutting down and restarting the whole system: the Linux machine and
 * the desktop session. Both save the machine first so nothing is lost.
 */
import { useSessionStore } from '@/stores/session';
import { useWindowsStore } from '@/stores/windows';

import { saveMachine, stopAutosave } from './persistence';
import { retryStartup } from './startup';
import { machine } from './vm/machine';

export async function shutDown(): Promise<void> {
  // Apps with unsaved work get a chance to save or cancel.
  if (!(await useWindowsStore.getState().requestCloseAll())) return;
  const session = useSessionStore.getState();
  session.setPhase('shutdown');
  stopAutosave();
  await saveMachine();
  machine.shutdown();
}

export async function restart(): Promise<void> {
  if (!(await useWindowsStore.getState().requestCloseAll())) return;
  const session = useSessionStore.getState();
  stopAutosave();
  await saveMachine();
  session.setPhase('boot');
  retryStartup();
}

/** Powers the machine back on from the shutdown screen. */
export function powerOn(): void {
  useSessionStore.getState().setPhase('boot');
  retryStartup();
}

/** Shows the lock screen over the running desktop. */
export function lockScreen(): void {
  const session = useSessionStore.getState();
  if (session.phase === 'desktop') session.setPhase('locked');
}

/** Closes every window and returns to the login screen. */
export async function logOut(): Promise<void> {
  if (!(await useWindowsStore.getState().requestCloseAll())) return;
  useSessionStore.getState().setPhase('login');
}
