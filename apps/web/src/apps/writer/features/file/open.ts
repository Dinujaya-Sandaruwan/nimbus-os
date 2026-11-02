import { undoDepth } from 'prosemirror-history';

import { showOpenDialog } from '@/stores/file-dialogs';
import { useWindowsStore } from '@/stores/windows';
import { basename, dirname } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';

import { isDirty } from '../../shared/editor/store';

import { documentsFolder, loadDocument, openable } from './io';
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

/** File › New: a new window, as Word opens one, blank or from a template. */
export function newDocument(template?: string): void {
  launchApp('writer', template ? { template } : undefined);
}

/** File › Close: closes the window, asking about unsaved changes first. */
export function closeDocument(ctx: FileContext): void {
  void useWindowsStore.getState().requestClose(ctx.windowId);
}
