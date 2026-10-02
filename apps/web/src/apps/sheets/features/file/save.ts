import { showDialog } from '@/stores/dialogs';
import { showSaveDialog } from '@/stores/file-dialogs';
import { useSessionStore } from '@/stores/session';
import { fs } from '@/system/fs';
import { canWrite } from '@/system/fs/access';
import { basename, dirname } from '@/system/fs/paths';

import type { Workbook, WorkbookProperties } from '../../shared/model/workbook';
import { isDirty, type Sheets, type SheetsStore } from '../../shared/store/store';

import {
  losesFeatures,
  saveKindOf,
  withExtension,
  type SaveKind,
  type WorkbookFormats,
} from './formats';
import { documentsFolder } from './load';
import { useSheetsOptions } from './options';
import { useRecentFiles } from './recent';
import { fileNotices } from './notices';

/**
 * Save and Save As, and the question asked before a window with unsaved
 * changes closes. Saving a workbook stamps its properties as Excel does:
 * who saved it last and when. Saving as CSV or text keeps only the active
 * sheet's values, which a bar over the grid then says.
 */

export interface FileContext {
  store: SheetsStore;
  windowId: string;
  formats: WorkbookFormats;
}

export async function alertFailure(ctx: FileContext, title: string, error: unknown): Promise<void> {
  await showDialog({
    title,
    message: error instanceof Error ? error.message : String(error),
    windowId: ctx.windowId,
    buttons: [{ label: 'OK', value: null, role: 'default' }],
  });
}

/** The name saves are signed with: Excel Options' user name, else the signed-in user's. */
export const authorName = (): string =>
  useSheetsOptions.getState().userName.trim() || useSessionStore.getState().displayName;

/** The properties a save records: the first save's author and date are kept. */
export function savedProperties(
  properties: WorkbookProperties,
  author: string,
  now: Date,
): WorkbookProperties {
  const stamp = now.toISOString().replace(/\.\d+Z$/, 'Z');
  return {
    ...properties,
    creator: properties.creator ?? author,
    created: properties.created ?? stamp,
    lastModifiedBy: author,
    modified: stamp,
  };
}

/** The workbook as the window shows it: the sheet in front and each sheet's selection. */
export function workbookToSave(state: Sheets, properties: WorkbookProperties): Workbook {
  const { engine, activeSheet, views } = state;
  const workbook = engine.workbook;
  return {
    ...workbook,
    activeSheet,
    properties,
    sheets: workbook.sheets.map((sheet) => {
      const view = sheet.id === activeSheet ? state : views[sheet.id];
      if (!view) return sheet;
      const { active, ranges } = view.selection;
      return { ...sheet, selection: { active, ranges } };
    }),
  };
}

const DELIMITERS: Record<Exclude<SaveKind, 'xlsx'>, string> = { csv: ',', tsv: '\t' };

async function write(ctx: FileContext, target: string, kind: SaveKind): Promise<boolean> {
  const { store, formats } = ctx;
  const state = store.getState();
  const workbook = state.engine.workbook;
  const properties =
    kind === 'xlsx' ? savedProperties(workbook.properties, authorName(), new Date()) : null;
  try {
    const data =
      kind === 'xlsx'
        ? formats.writeXlsx(workbookToSave(state, properties ?? workbook.properties))
        : formats.writeText(workbook, state.activeSheet, DELIMITERS[kind]);
    await fs.write(target, data);
  } catch (error) {
    await alertFailure(ctx, `‘${basename(target)}’ couldn’t be saved.`, error);
    return false;
  }
  // The stamp isn't an edit, so it stays out of Undo; whatever changed while writing still counts as unsaved.
  if (properties) workbook.properties = properties;
  store.getState().set({ path: target, name: basename(target), savedVersion: state.version });
  useRecentFiles.getState().used(target);
  fileNotices(store)
    .getState()
    .saved(losesFeatures(kind) && useSheetsOptions.getState().csvWarning ? kind : null);
  return true;
}

/**
 * Asks where to save, and saves there. The kind is the one asked for, as
 * Save As's file type list gives it, else told by the name typed, else a
 * workbook.
 */
export async function saveFileAs(ctx: FileContext, kind?: SaveKind): Promise<boolean> {
  const { path, name } = ctx.store.getState();
  const suggested = kind ?? saveKindOf(name) ?? 'xlsx';
  const target = await showSaveDialog({
    windowId: ctx.windowId,
    directory: path ? dirname(path) : documentsFolder(),
    defaultName: withExtension(name, suggested),
    title: 'Save As',
  });
  if (!target) return false;
  const chosen = kind ?? saveKindOf(target) ?? 'xlsx';
  return write(ctx, withExtension(target, chosen), chosen);
}

/** Saves in place, in the file's own format; a new, read-only or foreign file asks where. */
export async function saveFile(ctx: FileContext): Promise<boolean> {
  const { path } = ctx.store.getState();
  const kind = path ? saveKindOf(path) : null;
  if (!path || !kind) return saveFileAs(ctx);
  const entry = await fs.stat(path).catch(() => null);
  if (entry && !canWrite(entry, useSessionStore.getState())) return saveFileAs(ctx);
  return write(ctx, path, kind);
}

/** Whether the window may close: its changes saved, or let go. */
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
