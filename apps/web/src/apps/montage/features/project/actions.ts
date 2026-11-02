/**
 * What the Project panel and the File menu do with the project: import,
 * make bins, delete, relink, make subclips, sequences and proxies. These
 * talk to the store, dialogs and filesystem; the edits themselves are in
 * items.ts, import.ts, relink.ts, derive.ts and proxies.ts.
 */
import { confirm, showDialog } from '@/stores/dialogs';
import { showOpenDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { carriesFiles, draggedPaths } from '@/system/fs/dnd';
import { importEntries, importFiles } from '@/system/fs/operations';
import { basename, dirname, join } from '@/system/fs/paths';

import { draggedItems } from '../../shared/dnd';
import { getInput } from '../../shared/media/input';
import { isImportable, probeMedia } from '../../shared/media/probe';
import { proxyFolder, proxyName, transcodeProxy } from '../../shared/media/proxy';
import { addItems } from '../../shared/model/items';
import type { Id, MediaInfo } from '../../shared/model/types';
import type { MontageStore } from '../../shared/store/store';
import { sequenceFromClip } from '../../shared/edit/new-sequence';
import { canSubclip, makeSubclip, sequenceSources } from './derive';
import { importPaths, partlyImported, type ImportFailure } from './import';
import { countUses, deleteItems, moveItems, newBin, withContents } from './items';
import { cameraSources } from './multicam';
import { attachProxy, detachProxies, hasProxies, proxyFiles } from './proxies';
import { lastMediaFolder, relinkPath, siblingGuesses } from './relink';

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
    const notes = partlyImported(items);
    if (notes.length) {
      await showDialog({
        title:
          notes.length === 1 ? 'A file is only partly usable' : 'Some files are only partly usable',
        message: notes.slice(0, 6).join('\n'),
        windowId,
        buttons: [{ label: 'OK', value: undefined, role: 'default' }],
      });
    }
  }
  await reportFailures(result.failures, windowId);
}

/** File › Import: picks a file to import into the open bin. */
export async function chooseImport(store: MontageStore, windowId: string): Promise<void> {
  const folder = lastMediaFolder(store.getState().project);
  const path = await showOpenDialog({
    windowId,
    title: 'Import',
    directory: folder && (await fs.stat(folder).catch(() => null)) ? folder : undefined,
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

export function canCreateMultiCamera(store: MontageStore): boolean {
  const { project, selectedItems } = store.getState();
  return cameraSources(project, selectedItems).length >= 2;
}

/** Asks how to line up the selected video files as angles of a multi-camera sequence. */
export function openMultiCamera(store: MontageStore): void {
  const { project, selectedItems, set } = store.getState();
  const itemIds = cameraSources(project, selectedItems).map((item) => item.id);
  set({ dialog: { kind: 'multi-camera-source', itemIds } });
}

/** Windows making proxies now; one batch at a time each. */
const makingProxies = new WeakSet<MontageStore>();

export function canCreateProxies(store: MontageStore): boolean {
  const { project, selectedItems } = store.getState();
  return !makingProxies.has(store) && proxyFiles(project, selectedItems).length > 0;
}

/** A proxy file name in `folder` no other file has yet. */
async function freeProxyPath(folder: string, name: string): Promise<string> {
  for (let n = 1; ; n++) {
    const path = join(folder, proxyName(name, n));
    if (!(await fs.stat(path).catch(() => null))) return path;
  }
}

/**
 * Proxy › Create Proxies: makes a small copy of each selected video file
 * in ~/Videos/Proxies, one after another with progress in the panel's
 * status, and attaches them all as one History step.
 */
export async function createProxies(store: MontageStore, windowId: string): Promise<void> {
  const { project, selectedItems } = store.getState();
  const files = proxyFiles(project, selectedItems);
  if (!files.length || makingProxies.has(store)) return;
  makingProxies.add(store);
  const made: { path: string; proxy: string }[] = [];
  const failures: ImportFailure[] = [];
  try {
    const folder = proxyFolder();
    for (const dir of [dirname(folder), folder]) if (!(await fs.stat(dir))) await fs.mkdir(dir);
    for (const [i, path] of files.entries()) {
      const count = files.length > 1 ? ` ${String(i + 1)} of ${String(files.length)}` : '';
      const status = (progress: number) => {
        const percent = String(Math.round(progress * 100));
        store.getState().set({ status: `Creating proxy${count}… ${percent}%` });
      };
      status(0);
      try {
        const data = await transcodeProxy(await getInput(path), status);
        const proxy = await freeProxyPath(folder, basename(path));
        await fs.write(proxy, data);
        made.push({ path, proxy });
      } catch (error) {
        failures.push({ path, message: error instanceof Error ? error.message : String(error) });
      }
    }
  } finally {
    makingProxies.delete(store);
    store.getState().set({ status: null });
  }
  const state = store.getState();
  const next = made.reduce((p, { path, proxy }) => attachProxy(p, path, proxy), state.project);
  if (next !== state.project) state.commit('Create Proxies', next);
  if (!failures.length) return;
  const shown = failures.map((f) => `${basename(f.path)}: ${f.message}`);
  await showDialog({
    title:
      failures.length === 1
        ? 'A proxy couldn’t be created'
        : `${String(failures.length)} proxies couldn’t be created`,
    message: shown.join('\n'),
    windowId,
    buttons: [{ label: 'OK', value: undefined, role: 'default' }],
  });
}

export function canDetachProxies(store: MontageStore): boolean {
  const { project, selectedItems } = store.getState();
  return hasProxies(project, selectedItems);
}

/** Proxy › Detach Proxies: the selected items play from their files again; the proxy files stay. */
export function detachSelectedProxies(store: MontageStore): void {
  const { project, selectedItems, commit } = store.getState();
  const next = detachProxies(project, selectedItems);
  if (next !== project) commit('Detach Proxies', next);
}
