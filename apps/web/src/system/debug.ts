/**
 * Development-only handle on the running system, used by end-to-end tests
 * and for poking at the machine from the browser console.
 */
import { useOverview } from '@/shell/overview/overview-store';
import { showOpenDialog, showSaveDialog } from '@/stores/file-dialogs';
import { usePackagesStore } from '@/stores/packages';
import { usePlayerStore } from '@/stores/player';
import { useSettingsStore } from '@/stores/settings';
import { useWindowsStore } from '@/stores/windows';

import { fs, fsEvents } from './fs';
import { saveMachine } from './persistence';
import { machine } from './vm/machine';

declare global {
  interface Window {
    __nimbus?: {
      machine: typeof machine;
      saveMachine: typeof saveMachine;
      packages: typeof usePackagesStore;
      player: typeof usePlayerStore;
      fileDialogs: { open: typeof showOpenDialog; save: typeof showSaveDialog };
      settings: typeof useSettingsStore;
      windows: typeof useWindowsStore;
      overview: typeof useOverview;
      fs: typeof fs;
      fsEvents: typeof fsEvents;
    };
  }
}

export function exposeDebugHandle(): void {
  window.__nimbus = {
    machine,
    saveMachine,
    packages: usePackagesStore,
    player: usePlayerStore,
    fileDialogs: { open: showOpenDialog, save: showSaveDialog },
    settings: useSettingsStore,
    windows: useWindowsStore,
    overview: useOverview,
    fs,
    fsEvents,
  };
}
