/**
 * The Trash, following the freedesktop.org layout so command-line tools
 * agree with the desktop: ~/.local/share/Trash/files holds the items and
 * info/<name>.trashinfo records where each came from.
 */
import { fs } from './index';
import { basename, dirname, join, uniqueName } from './paths';

export function trashDir(home = fs.home()): string {
  return join(home, '.local/share/Trash');
}

export function trashFilesDir(home = fs.home()): string {
  return join(trashDir(home), 'files');
}

async function ensureDir(path: string): Promise<void> {
  if (await fs.stat(path)) return;
  await ensureDir(dirname(path));
  await fs.mkdir(path);
}

export async function ensureTrash(): Promise<void> {
  await ensureDir(trashFilesDir());
  await ensureDir(join(trashDir(), 'info'));
}

function infoFile(originalPath: string): string {
  const date = new Date().toISOString().slice(0, 19);
  return `[Trash Info]\nPath=${encodeURI(originalPath)}\nDeletionDate=${date}\n`;
}

/** Moves items to the Trash; returns their new paths. */
export async function moveToTrash(paths: string[]): Promise<string[]> {
  await ensureTrash();
  const files = trashFilesDir();
  const moved: string[] = [];
  for (const path of paths) {
    const taken = (await fs.list(files)).map((entry) => entry.name);
    const name = uniqueName(basename(path), taken);
    await fs.write(join(trashDir(), 'info', `${name}.trashinfo`), infoFile(path));
    await fs.rename(path, join(files, name));
    moved.push(join(files, name));
  }
  return moved;
}

/** Where a trashed item came from, if its info file survived. */
export async function originalPath(trashedName: string): Promise<string | null> {
  try {
    const info = await fs.readText(join(trashDir(), 'info', `${trashedName}.trashinfo`));
    const match = /^Path=(.*)$/m.exec(info);
    return match?.[1] ? decodeURI(match[1]) : null;
  } catch {
    return null;
  }
}

/** Puts a trashed item back where it was (renaming it if that name is taken). */
export async function restoreFromTrash(trashedName: string): Promise<string> {
  const original = (await originalPath(trashedName)) ?? join(fs.home(), trashedName);
  const parent = dirname(original);
  await ensureDir(parent);
  const taken = (await fs.list(parent)).map((entry) => entry.name);
  const target = join(parent, uniqueName(basename(original), taken));
  await fs.rename(join(trashFilesDir(), trashedName), target);
  await fs.remove(join(trashDir(), 'info', `${trashedName}.trashinfo`)).catch(() => undefined);
  return target;
}

/** Permanently deletes one item from the Trash, with its record. */
export async function deleteFromTrash(trashedName: string): Promise<void> {
  await fs.remove(join(trashFilesDir(), trashedName));
  await fs.remove(join(trashDir(), 'info', `${trashedName}.trashinfo`)).catch(() => undefined);
}

export async function trashCount(): Promise<number> {
  try {
    return (await fs.list(trashFilesDir())).length;
  } catch {
    return 0;
  }
}

/** Permanently deletes everything in the Trash. */
export async function emptyTrash(): Promise<void> {
  for (const folder of ['files', 'info']) {
    const dir = join(trashDir(), folder);
    const entries = await fs.list(dir).catch(() => []);
    for (const entry of entries) await fs.remove(entry.path);
  }
}
