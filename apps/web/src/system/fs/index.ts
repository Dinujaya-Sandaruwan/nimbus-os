/**
 * The Linux filesystem as seen by apps. Calls go to the emulator worker,
 * which reads and writes the guest's 9p root directly, using the signed-in
 * user's permissions.
 */
import { useEffect, useState } from 'react';

import { Emitter } from '@/lib/emitter';
import { useSessionStore } from '@/stores/session';

import { machine } from '../vm/machine';
import type { Credentials, FileEntry, FsChanges } from '../vm/worker/types';

import { normalize } from './paths';

export type { FileEntry, FsChanges };

function who(): Credentials {
  const { uid, gids } = useSessionStore.getState();
  return { uid, gids };
}

/** Change notifications, re-emitted from the machine. */
export const fsEvents = new Emitter<{ change: FsChanges }>();
machine.events.on('fs', (changes) => fsEvents.emit('change', changes));

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const fs = {
  home(): string {
    const user = useSessionStore.getState().user;
    return user === 'root' ? '/root' : `/home/${user}`;
  },
  stat: (path: string) => machine.call('fsStat', normalize(path)),
  list: (path: string) => machine.call('fsList', normalize(path), who()),
  read: (path: string) => machine.call('fsRead', normalize(path), who()),
  /** Reads up to `length` bytes starting at `offset`. */
  readRange: (path: string, offset: number, length: number) =>
    machine.call('fsRead', normalize(path), who(), { offset, length }),
  async readText(path: string): Promise<string> {
    return decoder.decode(await fs.read(path));
  },
  write(path: string, data: Uint8Array | string) {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    return machine.callWithTransfer('fsWrite', [bytes.buffer], normalize(path), bytes, who());
  },
  mkdir: (path: string) => machine.call('fsMkdir', normalize(path), who()),
  rename: (from: string, to: string) =>
    machine.call('fsRename', normalize(from), normalize(to), who()),
  copy: (from: string, to: string) => machine.call('fsCopy', normalize(from), normalize(to), who()),
  remove: (path: string) => machine.call('fsRemove', normalize(path), who()),
  chmod: (path: string, mode: number) => machine.call('fsChmod', normalize(path), mode, who()),
  search: (query: string, roots: string[], limit = 50) =>
    machine.call('fsSearch', query, roots, limit),
  usage: () => machine.call('fsUsage'),
};

export interface DirectoryState {
  entries: FileEntry[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

/** Lists a folder and keeps the listing up to date as files change. */
export function useDirectory(path: string | null): DirectoryState {
  const [state, setState] = useState<{
    entries: FileEntry[];
    error: string | null;
    loading: boolean;
  }>({
    entries: [],
    error: null,
    loading: true,
  });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    fs.list(path).then(
      (entries) => {
        if (!cancelled) setState({ entries, error: null, loading: false });
      },
      (error: unknown) => {
        if (!cancelled) {
          setState({
            entries: [],
            error: error instanceof Error ? error.message : String(error),
            loading: false,
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [path, version]);

  useEffect(() => {
    if (!path) return;
    const target = normalize(path);
    return fsEvents.on('change', (changes) => {
      const ids = new Set(changes.files);
      if (changes.dirs.includes(target) || state.entries.some((entry) => ids.has(entry.id))) {
        setVersion((v) => v + 1);
      }
    });
  }, [path, state.entries]);

  return { ...state, refresh: () => setVersion((v) => v + 1) };
}
