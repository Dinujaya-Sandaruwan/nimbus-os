/** Gives Code windows' workbenches access to the desktop's services. */
import { fs, fsEvents } from '@/system/fs';
import { moveToTrash } from '@/system/fs/trash';
import { launchApp } from '@/system/launch';
import { machine } from '@/system/vm/machine';
import { useSessionStore } from '@/stores/session';

import type { CodeHost } from './types';

function createHost(): CodeHost {
  return {
    fs: {
      stat: fs.stat,
      list: fs.list,
      read: fs.read,
      // The data comes from the workbench's realm and may be a view of a
      // larger buffer it still uses; the write transfers its own copy.
      write: (path, data) => fs.write(path, new Uint8Array(data)),
      mkdir: fs.mkdir,
      rename: fs.rename,
      copy: fs.copy,
      remove: fs.remove,
      trash: moveToTrash,
      watch: (listener) => fsEvents.on('change', listener),
    },
    who() {
      const { uid, gids } = useSessionStore.getState();
      return { uid, gids, home: fs.home() };
    },
    openWindow(path) {
      launchApp('editor', path ? { path } : undefined);
    },
    openPty(options) {
      return machine.agent.openPty({ ...options, user: useSessionStore.getState().user });
    },
    spawn(command, options) {
      return machine.agent.spawn(command, { ...options, user: useSessionStore.getState().user });
    },
    // What the desktop shows, as the theme controller applies it.
    isDark: () => document.documentElement.dataset.theme === 'dark',
    onAppearanceChange(listener) {
      const observer = new MutationObserver(listener);
      observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
      return () => observer.disconnect();
    },
  };
}

export function installCodeHost(): void {
  // Replaced each time, so windows opened after an update get the new one.
  window.nimbusCodeHost = createHost();
}
