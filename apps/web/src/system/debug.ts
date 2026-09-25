/**
 * Development-only handle on the running system, used by end-to-end tests
 * and for poking at the machine from the browser console.
 */
import { useOverview } from '@/shell/overview/overview-store';
import { useWindowsStore } from '@/stores/windows';

import { saveMachine } from './persistence';
import { machine } from './vm/machine';

declare global {
  interface Window {
    __nimbus?: {
      machine: typeof machine;
      saveMachine: typeof saveMachine;
      windows: typeof useWindowsStore;
      overview: typeof useOverview;
    };
  }
}

export function exposeDebugHandle(): void {
  window.__nimbus = { machine, saveMachine, windows: useWindowsStore, overview: useOverview };
}
