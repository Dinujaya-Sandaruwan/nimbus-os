import { undoDepth } from 'prosemirror-history';

import { showOpenDialog } from '@/stores/file-dialogs';
import { useWindowsStore } from '@/stores/windows';
import { carriesFiles, draggedPaths } from '@/system/fs/dnd';
import { importFiles } from '@/system/fs/operations';
import { basename, dirname } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';

import { isDirty } from '../../shared/editor/store';

import { documentsFolder, loadDocument, openable, opensName } from './io';
import { alertFailure, painted, type FileContext } from './save';

/**
 * New, Open and Close. A document opens in the window it's asked from
 * when that window holds an untouched new document, as Word replaces
 * Document1; otherwise in a window of its own.
 */

/** Whether the window holds a new document nobody has typed in. */
function untouched(ctx: FileContext): boolean {
  const state = ctx.store.getState();
  return !state.path && !isDirty(state) && (undoDepth(state.editor) as number) === 0;
}

export async function openPath(ctx: FileContext, path: string): Promise<void> {
  if (!untouched(ctx)) {
    launchApp('writer', { path });
    return;
  }
  const { busy, set } = ctx.store.getState();
  if (busy) return;
  set({ busy: `Opening “${basename(path)}”…` });
  try {
    await painted();
    const doc = await loadDocument(path, ctx.format);
    ctx.store.getState().load(doc, path, basename(path));
  } catch (error) {
    await alertFailure(ctx, `“${basename(path)}” couldn’t be opened.`, error);
  } finally {
    set({ busy: null });
  }
}

export async function openFile(ctx: FileContext): Promise<void> {
  const { path } = ctx.store.getState();
  const target = await showOpenDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : documentsFolder(),
    accept: openable(ctx.format),
    title: 'Open',
  });
  if (target) await openPath(ctx, target);
}

/**
 * Opens the documents dropped on the window: the first here when it's
 * untouched, the rest each in a window of their own. Returns whether there
 * were any, so that pictures among a drag still go to the page.
 */
export function dropDocuments(ctx: FileContext, data: DataTransfer): boolean {
  if (!carriesFiles(data)) return false;
  const wanted = (name: string) => opensName(name, ctx.format);
  const paths = draggedPaths(data)?.filter(wanted);
  if (paths?.length) {
    void (async () => {
      for (const path of paths) await openPath(ctx, path);
    })();
    return true;
  }
  // Host files are only readable during the drop event, so take them now; they
  // are copied into Documents, as a browser keeps downloads, and open from there.
  const files = [...data.files].filter((file) => wanted(file.name));
  if (!files.length) return false;
  void (async () => {
    for (const path of await importFiles(files, documentsFolder())) await openPath(ctx, path);
  })();
  return true;
}

/** File › New: a new window, as Word opens one, blank or from a template. */
export function newDocument(template?: string): void {
  launchApp('writer', template ? { template } : undefined);
}

/** File › Close: closes the window, asking about unsaved changes first. */
export function closeDocument(ctx: FileContext): void {
  void useWindowsStore.getState().requestClose(ctx.windowId);
}
