import { showOpenDialog } from '@/stores/file-dialogs';
import { useWindowsStore } from '@/stores/windows';
import { carriesFiles, draggedPaths } from '@/system/fs/dnd';
import { importFiles } from '@/system/fs/operations';
import { dirname } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';

import type { Deck } from '../../shared/model/types';
import { isDirty } from '../../shared/store/store';

import { isDeckFile, openable } from './formats';
import { describeProblem, documentsFolder, loadDeck, openedAs } from './load';
import { alertFailure, type FileContext } from './save';
import type { Template } from './templates';

/** Whether the window holds a new presentation nobody has touched. */
export function untouched(ctx: FileContext): boolean {
  const state = ctx.store.getState();
  return !state.path && !isDirty(state) && state.history.past.length === 0;
}

function warn(warnings: string[]): string | null {
  return warnings.length ? warnings.join(' ') : null;
}

/** Opens `path` here when this window is untouched, else in a new window. */
export async function openPath(ctx: FileContext, path: string): Promise<boolean> {
  if (!untouched(ctx)) {
    launchApp('slides', { path });
    return true;
  }
  try {
    const opened = await loadDeck(path, ctx.formats);
    const as = openedAs(path);
    ctx.store.getState().replaceDeck(opened.deck, as.path, as.name);
    ctx.store.setState({ backstage: null, notice: warn(opened.warnings) });
    return true;
  } catch (error) {
    const { title, message } = describeProblem(error, path);
    await alertFailure(ctx, title, new Error(message));
    return false;
  }
}

export async function openFile(ctx: FileContext): Promise<boolean> {
  const { path } = ctx.store.getState();
  const target = await showOpenDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : documentsFolder(),
    accept: openable,
    title: 'Open',
  });
  return target ? openPath(ctx, target) : false;
}

export const canDrop = (data: DataTransfer): boolean => carriesFiles(data);

/** Opens presentations dropped on the window. Returns whether the drop was File's. */
export function dropFiles(ctx: FileContext, data: DataTransfer): boolean {
  if (!carriesFiles(data)) return false;
  const paths = draggedPaths(data);
  if (paths) {
    const decks = paths.filter(isDeckFile);
    if (!decks.length) return false;
    void (async () => {
      for (const path of decks) await openPath(ctx, path);
    })();
    return true;
  }
  const files = [...data.files].filter((file) => isDeckFile(file.name));
  if (!files.length) return false;
  void (async () => {
    for (const path of await importFiles(files, documentsFolder())) await openPath(ctx, path);
  })();
  return true;
}

function show(ctx: FileContext, deck: Deck, name: string): void {
  ctx.store.getState().replaceDeck(deck, null, name);
  ctx.store.setState({ backstage: null, notice: null });
}

/** File › New: here when the window is untouched, else in a new window. */
export function newFromTemplate(ctx: FileContext, template: Template): void {
  if (!untouched(ctx)) {
    launchApp('slides', { template: template.id });
    return;
  }
  show(ctx, template.build(), template.id === 'blank' ? 'Presentation1' : `${template.name}1`);
}

export function closeDeck(ctx: FileContext): void {
  void useWindowsStore.getState().requestClose(ctx.windowId);
}
