/**
 * File operations shared by Files, the desktop and drag and drop, with
 * user-facing error reporting.
 */
import { confirm } from '@/stores/dialogs';
import { playSound } from '@/system/sounds';
import { notify } from '@/stores/notifications';
import { fs } from '@/system/fs';
import { basename, dirname, join, uniqueName } from '@/system/fs/paths';
import {
  deleteFromTrash,
  emptyTrash as emptyTrashNow,
  moveToTrash,
  trashCount,
  trashFilesDir,
} from '@/system/fs/trash';

export function reportError(title: string, error: unknown): void {
  notify({ appId: 'files', title, body: error instanceof Error ? error.message : String(error) });
}

async function namesIn(dir: string): Promise<string[]> {
  return (await fs.list(dir)).map((entry) => entry.name);
}

export async function newFolder(dir: string, name = 'untitled folder'): Promise<string | null> {
  try {
    const path = join(dir, uniqueName(name, await namesIn(dir)));
    await fs.mkdir(path);
    return path;
  } catch (error) {
    reportError('Couldn’t create the folder', error);
    return null;
  }
}

export async function newTextFile(dir: string): Promise<string | null> {
  try {
    const path = join(dir, uniqueName('untitled.txt', await namesIn(dir)));
    await fs.write(path, '');
    return path;
  } catch (error) {
    reportError('Couldn’t create the file', error);
    return null;
  }
}

export async function renameItem(path: string, name: string): Promise<string | null> {
  const trimmed = name.trim();
  if (!trimmed || trimmed === basename(path)) return null;
  if (trimmed.includes('/')) {
    reportError('Couldn’t rename', new Error('Names can’t contain “/”.'));
    return null;
  }
  try {
    const target = join(dirname(path), trimmed);
    await fs.rename(path, target);
    return target;
  } catch (error) {
    reportError('Couldn’t rename', error);
    return null;
  }
}

export async function duplicate(paths: string[]): Promise<string[]> {
  const created: string[] = [];
  for (const path of paths) {
    try {
      const dir = dirname(path);
      const target = join(dir, uniqueName(basename(path), await namesIn(dir), ' copy'));
      await fs.copy(path, target);
      created.push(target);
    } catch (error) {
      reportError(`Couldn’t duplicate “${basename(path)}”`, error);
    }
  }
  return created;
}

/** Copies (or moves) items into a folder, renaming on name clashes. */
export async function transfer(
  paths: string[],
  dir: string,
  mode: 'copy' | 'move',
): Promise<string[]> {
  const done: string[] = [];
  for (const path of paths) {
    if (mode === 'move' && dirname(path) === dir) continue;
    if (dir === path || dir.startsWith(`${path}/`)) {
      reportError('Couldn’t move', new Error(`“${basename(path)}” can’t be put inside itself.`));
      continue;
    }
    try {
      const target = join(
        dir,
        uniqueName(
          basename(path),
          await namesIn(dir),
          mode === 'copy' && dirname(path) === dir ? ' copy' : '',
        ),
      );
      if (mode === 'copy') await fs.copy(path, target);
      else await fs.rename(path, target);
      done.push(target);
    } catch (error) {
      reportError(`Couldn’t ${mode} “${basename(path)}”`, error);
    }
  }
  return done;
}

export async function trash(paths: string[]): Promise<void> {
  try {
    await moveToTrash(paths);
    playSound('trash');
  } catch (error) {
    reportError('Couldn’t move to the Trash', error);
  }
}

/** Writes files dropped from the host computer into a folder. */
export async function importFiles(files: File[], dir: string): Promise<string[]> {
  const written: string[] = [];
  for (const file of files) {
    try {
      const target = join(dir, uniqueName(file.name, await namesIn(dir)));
      await fs.write(target, new Uint8Array(await file.arrayBuffer()));
      written.push(target);
    } catch (error) {
      reportError(`Couldn’t copy “${file.name}”`, error);
    }
  }
  return written;
}

function hostFile(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

/** A host folder's children; the reader hands them over in batches. */
async function hostChildren(entry: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = entry.createReader();
  const children: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject),
    );
    if (!batch.length) return children;
    children.push(...batch);
  }
}

async function writeHostEntry(entry: FileSystemEntry, target: string): Promise<void> {
  if (entry.isDirectory) {
    await fs.mkdir(target);
    for (const child of await hostChildren(entry as FileSystemDirectoryEntry)) {
      await writeHostEntry(child, join(target, child.name));
    }
  } else {
    const file = await hostFile(entry as FileSystemFileEntry);
    await fs.write(target, new Uint8Array(await file.arrayBuffer()));
  }
}

/**
 * Writes files and folders dropped from the host computer into a folder,
 * recreating each folder's contents.
 */
export async function importEntries(entries: FileSystemEntry[], dir: string): Promise<string[]> {
  const written: string[] = [];
  for (const entry of entries) {
    try {
      const target = join(dir, uniqueName(entry.name, await namesIn(dir)));
      await writeHostEntry(entry, target);
      written.push(target);
    } catch (error) {
      reportError(`Couldn’t copy “${entry.name}”`, error);
    }
  }
  return written;
}

/** Saves a file from Linux to the host computer's downloads. */
export async function download(path: string): Promise<void> {
  try {
    const data = await fs.read(path);
    const url = URL.createObjectURL(new Blob([data]));
    const link = document.createElement('a');
    link.href = url;
    link.download = basename(path);
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (error) {
    reportError('Couldn’t download', error);
  }
}

const IRREVERSIBLE = 'You can’t undo this action.';

/**
 * Deletes items for good after asking. Items in the Trash lose their
 * Trash record too. Returns whether anything was deleted.
 */
export async function deletePermanently(paths: string[], windowId?: string): Promise<boolean> {
  if (!paths.length) return false;
  const ok = await confirm({
    title:
      paths.length === 1
        ? `Delete “${basename(paths[0] ?? '')}” immediately?`
        : `Delete ${paths.length} items immediately?`,
    message: IRREVERSIBLE,
    confirmLabel: 'Delete',
    destructive: true,
    windowId,
    appId: 'files',
  });
  if (!ok) return false;
  const trashFiles = trashFilesDir();
  for (const path of paths) {
    try {
      if (dirname(path) === trashFiles) await deleteFromTrash(basename(path));
      else await fs.remove(path);
    } catch (error) {
      reportError(`Couldn’t delete “${basename(path)}”`, error);
    }
  }
  return true;
}

/** Empties the Trash after asking. */
export async function emptyTrash(windowId?: string): Promise<void> {
  const count = await trashCount();
  if (count === 0) return;
  const ok = await confirm({
    title: 'Are you sure you want to permanently erase the items in the Trash?',
    message: `${count === 1 ? '1 item' : `${count} items`} will be deleted. ${IRREVERSIBLE}`,
    confirmLabel: 'Empty Trash',
    destructive: true,
    windowId,
    appId: 'files',
  });
  if (!ok) return;
  try {
    await emptyTrashNow();
    playSound('trash');
  } catch (error) {
    reportError('Couldn’t empty the Trash', error);
  }
}
