/**
 * New, Open, Save, Save As, Revert: moving documents in and out of files.
 */
import { showDialog } from '@/stores/dialogs';
import { showOpenDialog, showSaveDialog } from '@/stores/file-dialogs';
import { useSessionStore } from '@/stores/session';
import { fs, type FileEntry } from '@/system/fs';
import { canWrite } from '@/system/fs/access';
import { basename, dirname, join } from '@/system/fs/paths';
import { typeOfEntry } from '@/system/fs/types';
import { launchApp } from '@/system/launch';

import { formatFor, readDocument, SAVE_FORMATS, withExtension, writeDocument } from '../io/files';
import { isDirty, type StudioStore } from '../state/store';

export interface CommandContext {
  store: StudioStore;
  windowId: string;
}

/** Files Studio can open. */
export const openable = (entry: FileEntry): boolean =>
  entry.type === 'directory' ||
  typeOfEntry(entry).category === 'image' ||
  /\.ora$/i.test(entry.name);

const MAX_BYTES = 256 * 1024 * 1024;

export function picturesFolder(): string {
  const user = useSessionStore.getState().user;
  return join(user === 'root' ? '/root' : `/home/${user}`, 'Pictures');
}

async function alert(ctx: CommandContext, title: string, error: unknown): Promise<void> {
  await showDialog({
    title,
    message: error instanceof Error ? error.message : String(error),
    windowId: ctx.windowId,
    buttons: [{ label: 'OK', value: null, role: 'default' }],
  });
}

/** Reads a file into a document. */
export async function loadFile(path: string) {
  const entry = await fs.stat(path);
  if (!entry) throw new Error('The file no longer exists.');
  if (entry.size > MAX_BYTES) throw new Error('This file is too large to open.');
  const bytes = await fs.read(path);
  return readDocument(bytes, typeOfEntry(entry).mime, entry.name);
}

export async function openFile(ctx: CommandContext): Promise<void> {
  const { path } = ctx.store.getState();
  const target = await showOpenDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : picturesFolder(),
    accept: openable,
    title: 'Open',
  });
  if (!target) return;
  const state = ctx.store.getState();
  // An untouched untitled window takes the file; otherwise open another window.
  if (!state.path && !isDirty(state) && state.history.index === 0) {
    try {
      state.load(await loadFile(target), target, basename(target));
    } catch (error) {
      await alert(ctx, `“${basename(target)}” couldn’t be opened.`, error);
    }
  } else {
    launchApp('studio', { path: target });
  }
}

async function write(ctx: CommandContext, target: string): Promise<boolean> {
  const format = formatFor(target) ?? SAVE_FORMATS[0];
  if (!format) return false;
  const { doc, setStatus } = ctx.store.getState();
  try {
    setStatus(`Saving ${basename(target)}…`);
    const bytes = await writeDocument(doc, format);
    await fs.write(target, bytes);
    // Whatever changed while writing still counts as unsaved.
    const state = ctx.store.getState();
    if (state.doc === doc) state.markSaved(target, basename(target));
    else state.set({ path: target, name: basename(target) });
    const flattened = !format.layered && doc.layers.length > 1;
    setStatus(flattened ? `Saved a flattened ${format.label} copy.` : `Saved ${basename(target)}.`);
    return true;
  } catch (error) {
    setStatus(null);
    await alert(ctx, `“${basename(target)}” couldn’t be saved.`, error);
    return false;
  }
}

export async function saveFileAs(ctx: CommandContext): Promise<boolean> {
  const { path, name, doc } = ctx.store.getState();
  // Layered work defaults to a format that keeps the layers.
  const current = path ? formatFor(path) : null;
  const layered = doc.layers.length > 1 || doc.layers.some((l) => l.kind !== 'pixel');
  const format = current && (current.layered || !layered) ? current : (SAVE_FORMATS[0] ?? current);
  const target = await showSaveDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : picturesFolder(),
    defaultName: format ? withExtension(name, format) : name,
    title: 'Save As',
  });
  if (!target) return false;
  const withFormat = formatFor(target) ? target : `${target}.${format?.extension ?? 'ora'}`;
  return write(ctx, withFormat);
}

export async function saveFile(ctx: CommandContext): Promise<boolean> {
  const { path } = ctx.store.getState();
  if (!path || !formatFor(path)) return saveFileAs(ctx);
  const entry = await fs.stat(path).catch(() => null);
  if (entry && !canWrite(entry, useSessionStore.getState())) return saveFileAs(ctx);
  return write(ctx, path);
}

export async function revertFile(ctx: CommandContext): Promise<void> {
  const { path } = ctx.store.getState();
  if (!path) return;
  try {
    ctx.store.getState().load(await loadFile(path), path, basename(path));
  } catch (error) {
    await alert(ctx, `“${basename(path)}” couldn’t be reopened.`, error);
  }
}

/** Asks about unsaved changes; true when it's fine to go on. */
export async function confirmDiscard(ctx: CommandContext): Promise<boolean> {
  const state = ctx.store.getState();
  if (!isDirty(state)) return true;
  const choice = await showDialog({
    title: `Do you want to save the changes you made to “${state.name}”?`,
    message: 'Your changes will be lost if you don’t save them.',
    windowId: ctx.windowId,
    buttons: [
      { label: 'Don’t Save', value: 'discard' },
      { label: 'Cancel', value: 'cancel', role: 'cancel' },
      { label: 'Save', value: 'save', role: 'default' },
    ],
  });
  if (choice === 'cancel') return false;
  if (choice === 'save') return saveFile(ctx);
  return true;
}
