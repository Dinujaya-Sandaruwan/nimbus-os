/**
 * Shutting down and restarting the whole system: the Linux machine and
 * the desktop session.
 */
import { useSessionStore } from '@/stores/session';

import { retryStartup } from './startup';
import { machine } from './vm/machine';

export function shutDown(): void {
  machine.shutdown();
  useSessionStore.getState().setPhase('shutdown');
}

export function restart(): void {
  const session = useSessionStore.getState();
  session.setPhase('boot');
  retryStartup();
}

/** Powers the machine back on from the shutdown screen. */
export function powerOn(): void {
  restart();
}
