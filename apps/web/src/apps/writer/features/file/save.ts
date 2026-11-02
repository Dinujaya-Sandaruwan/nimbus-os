import type { Node as PMNode } from 'prosemirror-model';

import { showDialog } from '@/stores/dialogs';
import { showSaveDialog } from '@/stores/file-dialogs';
import { useSessionStore } from '@/stores/session';
import { fs } from '@/system/fs';
import { canWrite } from '@/system/fs/access';
import { basename, dirname } from '@/system/fs/paths';

import { isDirty, type WriterStore } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import type { DocProperties } from '../../shared/model/types';

import { documentsFolder, isWordFile, withDocx, type FileFormat } from './io';
import { useRecentFiles } from './recent';

/**
 * Save and Save As, and the question asked before a window with unsaved
 * changes closes. Saving stamps the document's properties as Word does:
 * who saved it last, when, and how many times.
 */

export interface FileContext {
  store: WriterStore;
  windowId: string;
  format: FileFormat;
}

export async function alertFailure(ctx: FileContext, title: string, error: unknown): Promise<void> {
  await showDialog({
    title,
    message: error instanceof Error ? error.message : String(error),
    windowId: ctx.windowId,
    buttons: [{ label: 'OK', value: null, role: 'default' }],
  });
}

/** The properties a save records: the first save's author and date are kept. */
export function savedProperties(
  properties: DocProperties,
  author: string,
  now: Date,
): DocProperties {
  const stamp = now.toISOString().replace(/\.\d+Z$/, 'Z');
  return {
    ...properties,
    creator: properties.creator ?? author,
    created: properties.created ?? stamp,
    lastModifiedBy: author,
    modified: stamp,
    revision: (properties.revision ?? 0) + 1,
  };
}

/** Lets the page paint what's just been shown, before work that holds it up. */
export const painted = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 32);
  });

async function write(ctx: FileContext, target: string): Promise<boolean> {
  const { store } = ctx;
  store.getState().set({ busy: `Saving “${basename(target)}”…` });
  try {
    await painted();
    return await writeNow(ctx, target);
  } finally {
    store.getState().set({ busy: null });
  }
}

/** Writes the document straight away, for AutoSave, which shows nothing while it does. */
export async function writeNow(ctx: FileContext, target: string): Promise<boolean> {
  const { store, format } = ctx;
  const before = store.getState().editor.doc;
  const author = useSessionStore.getState().displayName;
  const properties = savedProperties(docAttrs(before).properties, author, new Date());
  const doc: PMNode = before.type.create({ ...before.attrs, properties }, before.content);
  try {
    await fs.write(target, format.write(doc));
  } catch (error) {
    await alertFailure(ctx, `“${basename(target)}” couldn’t be saved.`, error);
    return false;
  }
  // The stamp isn't an edit, so it stays out of Undo; whatever changed while writing still counts as unsaved.
  const { editor, apply, set } = store.getState();
  const unchanged = editor.doc === before;
  apply(editor.tr.setDocAttribute('properties', properties).setMeta('addToHistory', false));
  set({
    saved: unchanged ? store.getState().editor.doc : doc,
    path: target,
    name: basename(target),
  });
  useRecentFiles.getState().used(target);
  return true;
}

export async function saveFileAs(ctx: FileContext): Promise<boolean> {
  // A second click while the first is at work does nothing.
  if (ctx.store.getState().busy) return false;
  const { path, name } = ctx.store.getState();
  const target = await showSaveDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : documentsFolder(),
    defaultName: withDocx(name),
    title: 'Save As',
  });
  if (!target) return false;
  return write(ctx, withDocx(target));
}

export async function saveFile(ctx: FileContext): Promise<boolean> {
  if (ctx.store.getState().busy) return false;
  const { path } = ctx.store.getState();
  if (!path || !isWordFile(path)) return saveFileAs(ctx);
  const entry = await fs.stat(path).catch(() => null);
  if (entry && !canWrite(entry, useSessionStore.getState())) return saveFileAs(ctx);
  return write(ctx, path);
}

/** Whether the window may close: its changes saved, or let go. */
export async function confirmClose(ctx: FileContext): Promise<boolean> {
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
