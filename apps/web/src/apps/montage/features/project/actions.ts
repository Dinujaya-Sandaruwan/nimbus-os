/**
 * What the Project panel and the File menu do with the project: import,
 * make bins, delete, relink, make subclips and sequences. These talk to
 * the store, dialogs and filesystem; the edits themselves are in items.ts,
 * import.ts, relink.ts and derive.ts.
 */
import { confirm, showDialog } from '@/stores/dialogs';
import { showOpenDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { carriesFiles, draggedPaths } from '@/system/fs/dnd';
import { importEntries, importFiles } from '@/system/fs/operations';
import { basename, dirname, join } from '@/system/fs/paths';

import { draggedItems } from '../../shared/dnd';
import { isImportable, probeMedia } from '../../shared/media/probe';
import { addItems } from '../../shared/model/items';
import type { Id, MediaInfo } from '../../shared/model/types';
import type { MontageStore } from '../../shared/store/store';
import { sequenceFromClip } from '../../shared/edit/new-sequence';
import { canSubclip, makeSubclip, sequenceSources } from './derive';
import { importPaths, type ImportFailure } from './import';
import { countUses, deleteItems, moveItems, newBin, withContents } from './items';
import { relinkPath, siblingGuesses } from './relink';

/** Where files dropped in from the host computer are copied, since Montage links to files. */
export function hostImportFolder(): string {
  return join(fs.home(), 'Videos');
}

async function reportFailures(failures: ImportFailure[], windowId: string): Promise<void> {
  if (!failures.length) return;
  const shown = failures.slice(0, 6).map((f) => `${basename(f.path)}: ${f.message}`);
  if (failures.length > shown.length)
    shown.push(`…and ${String(failures.length - shown.length)} more.`);
  await showDialog({
    title:
      failures.length === 1
        ? 'A file couldn’t be imported'
        : `${String(failures.length)} files couldn’t be imported`,
    message: shown.join('\n'),
    windowId,
    buttons: [{ label: 'OK', value: undefined, role: 'default' }],
  });
}

/** Imports files and folders into a bin, then selects what came in. */
export async function importInto(
  store: MontageStore,
  paths: readonly string[],
  binId: Id | null,
  windowId: string,
): Promise<void> {
  if (!paths.length) return;
  const before = store.getState().project;
  const result = await importPaths(before, paths, binId, {
    onProgress: (done, total) => {
      store.getState().set({
        status: total > 1 ? `Importing ${String(done)} of ${String(total)}…` : 'Importing…',
      });
    },
  });
  const state = store.getState();
  state.set({ status: null });
  // Other edits may have landed while probing; add the new items to the project as it is now.
  const fresh = Object.values(result.project.items).filter((item) => !(item.id in before.items));
  if (fresh.length) {
    const target = binId && !(binId in state.project.items) ? null : binId;
    const items = fresh.map((item) =>
      item.binId === binId && target !== binId ? { ...item, binId: target } : item,
    );
    state.commit('Import', addItems(state.project, items));
    state.set({ selectedItems: result.added });
  }
  await reportFailures(result.failures, windowId);
}

/** File › Import: picks a file to import into the open bin. */
export async function chooseImport(store: MontageStore, windowId: string): Promise<void> {
  const path = await showOpenDialog({
    windowId,
    title: 'Import',
    accept: (entry) => isImportable(entry.name),
    acceptLabel: 'Import',
  });
  if (path) await importInto(store, [path], store.getState().currentBin, windowId);
}

/**
 * Handles a drop on the Project panel: project items move into the bin,
 * files from Files are imported where they are, and files from the host
 * computer are first copied into ~/Videos. Must be called during the drop.
 */
export function dropOnBin(
  store: MontageStore,
  data: DataTransfer,
  binId: Id | null,
  windowId: string,
): boolean {
  const ids = draggedItems(data);
  if (ids.length) {
    const { project, commit } = store.getState();
    const next = moveItems(project, ids, binId);
    if (next !== project) commit('Move', next);
    return true;
  }
  if (!carriesFiles(data)) return false;
  const paths = draggedPaths(data);
  if (paths) {
    void importInto(store, paths, binId, windowId);
    return true;
  }
  // Host entries are only readable during the drop event, so grab them now.
  const entries = [...data.items]
    .filter((item) => item.kind === 'file')
    .map((item) => item.webkitGetAsEntry());
  const files = [...data.files];
  void (async () => {
    const dir = hostImportFolder();
    if (!(await fs.stat(dir))) await fs.mkdir(dir);
    const copied =
      entries.length && entries.every((entry) => entry !== null)
        ? await importEntries(entries, dir)
        : await importFiles(files, dir);
    await importInto(store, copied, binId, windowId);
  })();
  return true;
}

/** Makes a bin in the open bin, selected with its name ready to type over. */
export function makeBin(store: MontageStore): void {
  const { project, currentBin, commit, set } = store.getState();
  const { project: next, bin } = newBin(project, currentBin);
  commit('New Bin', next);
  set({ selectedItems: [bin.id], renamingItem: bin.id });
}

/** Deletes the selected items, asking first if sequences use them. */
export async function deleteSelected(store: MontageStore, windowId: string): Promise<void> {
  const { project, selectedItems } = store.getState();
  if (!selectedItems.length) return;
  const uses = countUses(project, withContents(project, selectedItems));
  if (uses > 0) {
    const ok = await confirm({
      title: 'Delete items used in sequences?',
      message: `${String(uses)} ${uses === 1 ? 'clip uses' : 'clips use'} these items and will be removed from their sequences.`,
      confirmLabel: 'Delete',
      destructive: true,
      windowId,
    });
    if (!ok) return;
  }
  const state = store.getState();
  state.commit('Clear', deleteItems(state.project, selectedItems));
  state.set({ selectedItems: [] });
}

async function probeOrNull(path: string): Promise<MediaInfo | null> {
  if (!(await fs.stat(path).catch(() => null))) return null;
  return probeMedia(path).catch(() => null);
}

/**
 * Link Media: asks where an offline item's file is now and points it
 * there, along with any other missing files from its folder that are
 * beside the new one.
 */
export async function linkMedia(
  store: MontageStore,
  id: Id,
  offline: ReadonlySet<Id>,
  windowId: string,
): Promise<void> {
  const item = store.getState().project.items[id];
  if (item?.kind !== 'media') return;
  const from = item.path;
  const folder = dirname(from);
  const path = await showOpenDialog({
    windowId,
    title: `Where is “${basename(from)}”?`,
    directory: (await fs.stat(folder).catch(() => null)) ? folder : undefined,
    accept: (entry) => isImportable(entry.name),
    acceptLabel: 'Link',
  });
  if (!path) return;
  const info = await probeOrNull(path);
  if (!info) {
    await showDialog({
      title: 'That file can’t be linked',
      message: `Montage couldn’t read ${basename(path)} as media.`,
      windowId,
      buttons: [{ label: 'OK', value: undefined, role: 'default' }],
    });
    return;
  }
  const guesses = siblingGuesses(store.getState().project, offline, from, path);
  const found = await Promise.all(guesses.map((guess) => probeOrNull(guess.to)));
  const state = store.getState();
  let project = relinkPath(state.project, from, path, info);
  guesses.forEach((guess, i) => {
    const guessInfo = found[i];
    if (guessInfo) project = relinkPath(project, guess.from, guess.to, guessInfo);
  });
  if (project !== state.project) state.commit('Link Media', project);
}

/** The selected item, if exactly one is selected. */
function selectedOne(store: MontageStore) {
  const { project, selectedItems } = store.getState();
  return selectedItems.length === 1 && selectedItems[0]
    ? project.items[selectedItems[0]]
    : undefined;
}

export function canMakeSubclip(store: MontageStore): boolean {
  return canSubclip(selectedOne(store));
}

/** Makes a subclip of the selected clip's marked part, named ready to type over. */
export function makeSubclipOf(store: MontageStore): void {
  const item = selectedOne(store);
  if (!canSubclip(item)) return;
  const state = store.getState();
  const { project, subclip } = makeSubclip(state.project, item);
  state.commit('Make Subclip', project);
  state.set({ selectedItems: [subclip.id], renamingItem: subclip.id });
}

export function canSequenceFromClip(store: MontageStore): boolean {
  const { project, selectedItems } = store.getState();
  return sequenceSources(project, selectedItems).length > 0;
}

/** File › New › Sequence From Clip: a sequence matching the first selected clip, opened. */
export function newSequenceFromClip(store: MontageStore): void {
  const state = store.getState();
  const [item] = sequenceSources(state.project, state.selectedItems);
  if (!item) return;
  const { project, sequence } = sequenceFromClip(state.project, item);
  state.commit('New Sequence From Clip', project);
  state.set({ selectedItems: [sequence.id] });
  state.openSequence(sequence.id);
}

/**
 * Opening a video from Files: imports it and cuts it into a sequence of
 * its own, ready to edit.
 */
export async function openMedia(
  store: MontageStore,
  windowId: string,
  path: string,
): Promise<void> {
  await importInto(store, [path], null, windowId);
  if (canSequenceFromClip(store)) newSequenceFromClip(store);
}
