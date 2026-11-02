import { showDialog } from '@/stores/dialogs';
import { showSaveDialog } from '@/stores/file-dialogs';
import { useSessionStore } from '@/stores/session';
import { fs } from '@/system/fs';
import { canWrite } from '@/system/fs/access';
import { basename, dirname } from '@/system/fs/paths';

import type { Deck } from '../../shared/model/types';
import type { Store } from '../../shared/store/ops';
import { isDirty } from '../../shared/store/store';

import { saveKindOf, withExtension, type DeckFormats, type SaveKind } from './formats';
import { documentsFolder } from './load';
import { useRecentFiles } from './recent';

export interface FileContext {
  store: Store;
  windowId: string;
  formats: DeckFormats;
}

export async function alertFailure(ctx: FileContext, title: string, error: unknown): Promise<void> {
  await showDialog({
    title,
    message: error instanceof Error ? error.message : String(error),
    windowId: ctx.windowId,
    buttons: [{ label: 'OK', value: null, role: 'default' }],
  });
}

/** Who saved it last and when; the first save's author and date are kept. */
export function savedProps(deck: Deck, author: string, now: Date): Deck['props'] {
  const stamp = now.toISOString().replace(/\.\d+Z$/, 'Z');
  return {
    ...deck.props,
    creator: deck.props.creator ?? author,
    created: deck.props.created ?? stamp,
    lastModifiedBy: author,
    modified: stamp,
  };
}

async function write(ctx: FileContext, target: string, kind: SaveKind): Promise<boolean> {
  const { store, formats } = ctx;
  // Typing still open goes in with the save.
  const state = store.getState();
  const { deck } = state;
  const author = useSessionStore.getState().displayName || 'Nimbus';
  const props = savedProps(deck, author, new Date());
  try {
    const data = await formats.write({ ...deck, props }, kind);
    await fs.write(target, data);
  } catch (error) {
    await alertFailure(ctx, `‘${basename(target)}’ couldn’t be saved.`, error);
    return false;
  }
  // Whatever changed while it was writing still counts as unsaved.
  const now = store.getState();
  store.setState({
    path: target,
    name: basename(target),
    saved: deck,
    ...(now.deck === deck ? { history: { ...now.history, coalesce: null } } : {}),
  });
  useRecentFiles.getState().used(target);
  return true;
}

export async function saveFileAs(ctx: FileContext, kind?: SaveKind): Promise<boolean> {
  const { path, name } = ctx.store.getState();
  const suggested = kind ?? saveKindOf(name) ?? 'pptx';
  const target = await showSaveDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : documentsFolder(),
    defaultName: withExtension(name, suggested),
    title: 'Save As',
  });
  if (!target) return false;
  const chosen = kind ?? saveKindOf(target) ?? 'pptx';
  return write(ctx, withExtension(target, chosen), chosen);
}

/** Saves in place, in the file's own format; a new or read-only file asks where. */
export async function saveFile(ctx: FileContext): Promise<boolean> {
  const { path } = ctx.store.getState();
  const kind = path ? saveKindOf(path) : null;
  if (!path || !kind) return saveFileAs(ctx);
  const entry = await fs.stat(path).catch(() => null);
  if (entry && !canWrite(entry, useSessionStore.getState())) return saveFileAs(ctx);
  return write(ctx, path, kind);
}

export async function confirmClose(ctx: FileContext): Promise<boolean> {
  const state = ctx.store.getState();
  if (!isDirty(state)) return true;
  const choice = await showDialog({
    title: `Want to save your changes to ‘${state.name}’?`,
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
