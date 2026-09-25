/**
 * Shutting down and restarting the whole system: the Linux machine and
 * the desktop session. Both save the machine first so nothing is lost.
 */
import { useSessionStore } from '@/stores/session';

import { saveMachine, stopAutosave } from './persistence';
import { retryStartup } from './startup';
import { machine } from './vm/machine';

export async function shutDown(): Promise<void> {
  const session = useSessionStore.getState();
  session.setPhase('shutdown');
  stopAutosave();
  await saveMachine();
  machine.shutdown();
}

export async function restart(): Promise<void> {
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
