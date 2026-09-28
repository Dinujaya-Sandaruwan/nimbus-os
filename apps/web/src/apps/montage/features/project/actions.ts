/**
 * What the Project panel and the File menu do with the project: import,
 * make bins, delete. These talk to the store, dialogs and filesystem;
 * the edits themselves are in items.ts and import.ts.
 */
import { confirm, showDialog } from '@/stores/dialogs';
import { showOpenDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { carriesFiles, draggedPaths } from '@/system/fs/dnd';
import { importEntries, importFiles } from '@/system/fs/operations';
import { join } from '@/system/fs/paths';

import { draggedItems } from '../../shared/dnd';
import { isImportable } from '../../shared/media/probe';
import type { Id } from '../../shared/model/types';
import type { MontageStore } from '../../shared/store/store';
import { importPaths, type ImportFailure } from './import';
import { addItems, countUses, deleteItems, moveItems, newBin, withContents } from './items';

/** Where files dropped in from the host computer are copied, since Montage links to files. */
export function hostImportFolder(): string {
  return join(fs.home(), 'Videos');
}

function basenameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

async function reportFailures(failures: ImportFailure[], windowId: string): Promise<void> {
  if (!failures.length) return;
  const shown = failures.slice(0, 6).map((f) => `${basenameOf(f.path)}: ${f.message}`);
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
