/** Creating, renaming and binning things in a vault, by their paths from its root. */
import { fs } from '@/system/fs';
import { reportError } from '@/system/fs/operations';
import { uniqueName } from '@/system/fs/paths';
import { moveToTrash, restoreFromTrash } from '@/system/fs/trash';
import { whyProtected } from '@/system/locks';
import { playSound } from '@/system/sounds';

import { fileName, folderOf, isNote } from './resolve';

const abs = (root: string, rel: string) => (rel ? `${root}/${rel}` : root);

/** Makes a folder and any missing parents. */
async function ensureFolder(root: string, folder: string): Promise<void> {
  if (!folder) return;
  let path = root;
  for (const part of folder.split('/')) {
    path = `${path}/${part}`;
    if (!(await fs.stat(path))) await fs.mkdir(path);
  }
}

/** Creates an empty note with a name nothing else in the folder has. Returns where. */
export async function createNote(
  root: string,
  folder: string,
  name = 'Untitled.md',
): Promise<string | null> {
  try {
    await ensureFolder(root, folder);
    const names = (await fs.list(abs(root, folder))).map((entry) => entry.name);
    const unique = uniqueName(name, names);
    const rel = folder ? `${folder}/${unique}` : unique;
    await fs.write(abs(root, rel), '');
    return rel;
  } catch (error) {
    reportError('Couldn’t create the note', error);
    return null;
  }
}

/** Creates a note with its text at a path known to be free, and any folders on the way. */
export async function writeNewNote(root: string, rel: string, text: string): Promise<boolean> {
  try {
    await ensureFolder(root, folderOf(rel));
    await fs.write(abs(root, rel), text);
    return true;
  } catch (error) {
    reportError('Couldn’t create the note', error);
    return false;
  }
}

/** Creates the note a link names but which doesn't exist yet, beside the root if it's bare. */
export function createLinkedNote(root: string, target: string): Promise<string | null> {
  const clean = target.replace(/\\/g, '/').replace(/^\/+/, '');
  const name = fileName(clean);
  return createNote(root, folderOf(clean), isNote(name) ? name : `${name}.md`);
}

export async function createFolder(root: string, parent: string): Promise<string | null> {
  try {
    const names = (await fs.list(abs(root, parent))).map((entry) => entry.name);
    const unique = uniqueName('Untitled', names);
    const rel = parent ? `${parent}/${unique}` : unique;
    await fs.mkdir(abs(root, rel));
    return rel;
  } catch (error) {
    reportError('Couldn’t create the folder', error);
    return null;
  }
}

/** A note keeps being a note even if its new name leaves off ".md". */
function fullName(rel: string, name: string, isFolder: boolean) {
  const wanted = name.trim();
  return !isFolder && isNote(rel) && !isNote(wanted) ? `${wanted}.md` : wanted;
}

/**
 * What's wrong with a new name, in words to show beside the field it was typed in,
 * or null if it can be tried.
 */
export async function renameProblem(
  root: string,
  rel: string,
  name: string,
  isFolder: boolean,
): Promise<string | null> {
  // Slashes make a path, and Obsidian won't name anything with these either.
  if (/[\\/:]/.test(name)) return 'A name can’t contain /, \\ or :.';
  const wanted = fullName(rel, name, isFolder);
  if (!name.trim() || wanted === fileName(rel)) return null;
  const folder = folderOf(rel);
  const taken = await fs.stat(abs(root, folder ? `${folder}/${wanted}` : wanted)).catch(() => null);
  return taken ? `“${wanted.replace(/\.md$/i, '')}” already exists here.` : null;
}

/** Renames in place. */
export async function renameEntry(
  root: string,
  rel: string,
  name: string,
  isFolder: boolean,
): Promise<string | null> {
  const wanted = fullName(rel, name, isFolder);
  if (!name.trim() || wanted === fileName(rel)) return null;
  const folder = folderOf(rel);
  const next = folder ? `${folder}/${wanted}` : wanted;
  try {
    if (await fs.stat(abs(root, next))) {
      throw new Error(`“${wanted}” already exists here.`);
    }
    await fs.rename(abs(root, rel), abs(root, next));
    return next;
  } catch (error) {
    reportError('Couldn’t rename', error);
    return null;
  }
}

/** Moves a file or folder into another folder, keeping its name. */
export async function moveEntry(root: string, rel: string, folder: string): Promise<string | null> {
  const name = fileName(rel);
  const next = folder ? `${folder}/${name}` : name;
  if (next === rel) return null;
  try {
    if (await fs.stat(abs(root, next))) {
      throw new Error(`“${name}” already exists in that folder.`);
    }
    await fs.rename(abs(root, rel), abs(root, next));
    return next;
  } catch (error) {
    reportError('Couldn’t move', error);
    return null;
  }
}

/** Copies a file beside itself under a name nothing there has. Returns where. */
export async function duplicateEntry(root: string, rel: string): Promise<string | null> {
  const folder = folderOf(rel);
  try {
    const names = (await fs.list(abs(root, folder))).map((entry) => entry.name);
    const unique = uniqueName(fileName(rel), names);
    const next = folder ? `${folder}/${unique}` : unique;
    await fs.copy(abs(root, rel), abs(root, next));
    return next;
  } catch (error) {
    reportError('Couldn’t make a copy', error);
    return null;
  }
}

/** Moves to the desktop's Trash, not the vault's hidden one, so Files can bring it back. */
/**
 * Moves it to the desktop's Trash, saying so if it can't. Returns the name it has there, which
 * the shared `trash` doesn't give back and putting it back needs.
 */
export async function trashEntry(root: string, rel: string): Promise<string | null> {
  const path = abs(root, rel);
  const title = 'Couldn’t move to the Trash';
  const reason = whyProtected(path, fs.home());
  if (reason) {
    reportError(title, new Error(reason));
    return null;
  }
  try {
    const [moved] = await moveToTrash([path]);
    playSound('trash');
    return moved?.slice(moved.lastIndexOf('/') + 1) ?? null;
  } catch (error) {
    reportError(title, error);
    return null;
  }
}

/** Puts something back from the Trash, returning where it now is in this vault, if it still is. */
export async function restoreEntry(root: string, trashed: string): Promise<string | null> {
  try {
    const path = await restoreFromTrash(trashed);
    return path.startsWith(`${root}/`) ? path.slice(root.length + 1) : null;
  } catch (error) {
    reportError('Couldn’t put it back', error);
    return null;
  }
}
