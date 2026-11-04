import { useMemo, type Dispatch, type SetStateAction } from 'react';

import { notify } from '@/stores/notifications';
import { reportError } from '@/system/fs/operations';
import { dirname } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';
import { openPath } from '@/system/open';

import { beforeMove, linkUpdateMessage, updateLinks } from '../features/moves/updateLinks';
import { prepareToday } from '../features/templates/today';
import type { TreeActions } from '../features/tree/FileTree';
import {
  activeTab,
  openNote,
  removePath,
  renamePath,
  setMode,
  type TabsState,
} from '../features/tabs/tabs';
import {
  createFolder,
  createLinkedNote,
  createNote,
  duplicateEntry,
  moveEntry,
  renameEntry,
  renameProblem,
  restoreEntry,
  trashEntry,
  writeNewNote,
} from '../shared/ops';
import { fileName, isNote, noteTitle, Resolver } from '../shared/resolve';
import { readVaultSettings } from '../shared/settings';
import type { NoteTarget, OpenOptions, VaultNavigator } from '../shared/types';

import type { Engine } from './useEngine';

const targetOf = ({ line, heading, block, find }: OpenOptions): NoteTarget | undefined =>
  line === undefined && heading === undefined && block === undefined
    ? undefined
    : { line, heading, block, find };

interface Wiring {
  setTabs: Dispatch<SetStateAction<TabsState>>;
  /** Shows the busy bar for as long as the work takes. */
  track: <T>(work: Promise<T>) => Promise<T>;
  onSearch: (query: string) => void;
  onExpandFolder: (folder: string) => void;
  /** After a file or folder has a new path, for whatever else remembers paths. */
  onMoved: (from: string, to: string) => void;
  /** A note made with no name of its own, whose title should be offered for typing over. */
  onNameNote: (rel: string) => void;
  /** Such a note is on its way, and what's typed until it arrives is meant for it. */
  onMakingNote: () => Promise<unknown>;
  /** It isn't coming after all. */
  onNoteFailed: () => void;
}

/** Everything that opens, creates or moves things, however it was asked for. */
export function useVaultActions(engine: Engine, wiring: Wiring) {
  const { root, index, store, io } = engine;
  const { setTabs, track, onSearch, onExpandFolder, onMoved, onNameNote } = wiring;
  const { onMakingNote, onNoteFailed } = wiring;

  return useMemo(() => {
    const showNew = (rel: string, options: OpenOptions = {}) => {
      // A new note is there to be written in.
      setTabs((state) => {
        const opened = openNote(state, rel, {
          newTab: options.newTab,
          target: targetOf(options),
        });
        const tab = activeTab(opened);
        return tab ? setMode(opened, tab.id, 'edit') : opened;
      });
    };

    /** So links and search find it now, not when the filesystem's news arrives. */
    const announce = async (rel: string) => {
      const entry = await io.stat(`${root}/${rel}`);
      if (entry) index.ingest(rel, '', entry);
    };

    const creating = new Map<string, Promise<string | null>>();

    const open: VaultNavigator['open'] = async (rel, options = {}) => {
      if (isNote(rel)) {
        setTabs((state) =>
          openNote(state, rel, { newTab: options.newTab, target: targetOf(options) }),
        );
        return;
      }
      await openPath(`${root}/${rel}`);
    };

    const nav: VaultNavigator = {
      open,
      follow: async (target, from, options = {}) => {
        // A name not found may only mean its folder hasn't been listed yet.
        await index.whenListed();
        const found = new Resolver(index.getSnapshot().files.keys()).resolve(target, from);
        if (found) {
          await open(found, options);
          return;
        }
        // Two clicks on two links to one new note make one note.
        const key = target.toLowerCase();
        const making =
          creating.get(key) ??
          track(
            createLinkedNote(root, target).then(async (rel) => {
              if (rel) await announce(rel);
              creating.delete(key);
              return rel;
            }),
          );
        creating.set(key, making);
        const rel = await making;
        if (rel) showNew(rel, options);
      },
      search: onSearch,
    };

    const newNoteIn = async (folder: string, name?: string) => {
      if (name) {
        const rel = await track(createNote(root, folder, name));
        if (!rel) return;
        await announce(rel);
        if (folder) onExpandFolder(folder);
        showNew(rel);
        return;
      }
      // Its keys stay in the hold until there's an editor to give them to.
      const editorReady = onMakingNote();
      let made = false;
      try {
        const rel = await track(createNote(root, folder));
        if (!rel) return;
        await editorReady;
        await announce(rel);
        if (folder) onExpandFolder(folder);
        showNew(rel);
        onNameNote(rel);
        made = true;
      } finally {
        if (!made) onNoteFailed();
      }
    };

    /** Saves first so the latest text moves, then brings along all that points at the old path. */
    const relocate = (
      rel: string,
      isFolder: boolean,
      failure: string,
      attempt: () => Promise<string | null>,
    ) =>
      track(
        (async () => {
          const saved = isFolder ? await store.flushAll() : await store.save(rel);
          // Typing that has carried on since only has to follow the note to its new name.
          if (!saved && store.hasTrouble(isFolder ? undefined : rel)) {
            reportError(failure, new Error('There are changes that couldn’t be saved.'));
            return;
          }
          const prior = beforeMove(index);
          const { alwaysUpdateLinks } = await readVaultSettings(io, root);
          const moveHeld = async () => {
            const resume = await store.holdSaves(rel);
            try {
              const moved = await attempt();
              if (moved) {
                store.rename(rel, moved);
                setTabs((state) => renamePath(state, rel, moved));
                onMoved(rel, moved);
              }
              return moved;
            } finally {
              resume();
            }
          };
          const next = await moveHeld();
          if (!next) return;
          const result = await updateLinks(
            engine,
            prior,
            { from: rel, to: next },
            alwaysUpdateLinks,
          );
          const message = linkUpdateMessage(result, alwaysUpdateLinks);
          if (message) notify({ appId: 'vault', ...message });
        })(),
      );

    const putBack = async (trashed: string) => {
      const rel = await restoreEntry(root, trashed);
      if (!rel) return;
      await announce(rel);
      if (isNote(rel)) await open(rel);
    };

    const tree: TreeActions = {
      newNote: (folder) => newNoteIn(folder),
      newFolder: async (parent) => {
        const made = await track(createFolder(root, parent));
        if (made && parent) onExpandFolder(parent);
      },
      rename: async (rel, name, isFolder) => {
        const problem = await renameProblem(root, rel, name, isFolder);
        if (problem) return problem;
        await relocate(rel, isFolder, 'Couldn’t rename', () =>
          renameEntry(root, rel, name, isFolder),
        );
        return null;
      },
      move: (rel, folder, isFolder) =>
        relocate(rel, isFolder, 'Couldn’t move', async () => {
          const next = await moveEntry(root, rel, folder);
          if (next && folder) onExpandFolder(folder);
          return next;
        }),
      trash: async (rel, isFolder) => {
        await track(
          (async () => {
            // Saved first, so what goes in the Trash is the latest, and no save brings it back.
            const saved = isFolder ? await store.flushAll() : await store.save(rel);
            if (!saved) {
              reportError(
                'Couldn’t move to the Trash',
                new Error('There are changes that couldn’t be saved.'),
              );
              return;
            }
            const trashed = await trashEntry(root, rel);
            if (!trashed) return;
            setTabs((state) => removePath(state, rel));
            let tookBack = false;
            notify({
              appId: 'vault',
              title: `“${isNote(rel) ? noteTitle(rel) : fileName(rel)}” moved to the Trash`,
              body: 'Click to put it back.',
              onClick: () => {
                if (tookBack) return;
                tookBack = true;
                void track(putBack(trashed));
              },
            });
          })(),
        );
      },
      duplicate: async (rel) => {
        const saved = await track(store.save(rel));
        const copy = saved ? await track(duplicateEntry(root, rel)) : null;
        if (!copy) return;
        await announce(copy);
        showNew(copy);
      },
      reveal: (rel, isFolder = !rel) => {
        const path = rel ? `${root}/${rel}` : root;
        launchApp('files', isFolder ? { path } : { path: dirname(path), select: path });
      },
    };

    let openingToday: Promise<void> | null = null;

    /** Today's note, made from the vault's settings and template the first time it's asked for. */
    const openToday = (): Promise<void> => {
      openingToday ??= track(
        (async () => {
          const { daily } = await readVaultSettings(io, root);
          const { rel, create } = await prepareToday(io, root, daily, new Date());
          if (create === null) {
            await open(rel);
            return;
          }
          if (!(await writeNewNote(root, rel, create))) return;
          const entry = await io.stat(`${root}/${rel}`);
          if (entry) index.ingest(rel, create, entry);
          showNew(rel);
        })(),
      ).finally(() => {
        openingToday = null;
      });
      return openingToday;
    };

    return { nav, tree, newNoteIn, openToday };
  }, [
    engine,
    root,
    index,
    store,
    io,
    setTabs,
    track,
    onSearch,
    onExpandFolder,
    onMoved,
    onNameNote,
    onMakingNote,
    onNoteFailed,
  ]);
}
