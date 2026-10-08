import { showOpenDialog } from '@/stores/file-dialogs';
import { useWindowsStore } from '@/stores/windows';
import { carriesFiles, draggedPaths } from '@/system/fs/dnd';
import { importFiles } from '@/system/fs/operations';
import { dirname } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';

import { isDirty } from '../../shared/store/store';

import { isExcelFile, isTextFile, openable, type OpenedFile } from './formats';
import { describeProblem, documentsFolder, loadWorkbook, openedAs } from './load';
import { alertFailure, type FileContext } from './save';
import type { Template } from './templates';

/**
 * New, Open and Close. A workbook opens in the window it's asked from
 * when that window holds an untouched new workbook, as Excel replaces
 * Book1; otherwise in a window of its own.
 */

/** Whether the window holds a new workbook nobody has typed in. */
export function untouched(ctx: FileContext): boolean {
  const state = ctx.store.getState();
  return !state.path && !isDirty(state) && state.version === 0 && state.undoLabel === null;
}

function show(ctx: FileContext, opened: OpenedFile, path: string | null, name: string) {
  const { load, set, focus } = ctx.store.getState();
  load(opened.workbook, path, name, opened.recalculate);
  set({ backstage: null });
  focus();
}

async function alertProblem(ctx: FileContext, error: unknown, path: string) {
  const { title, message } = describeProblem(error, path);
  await alertFailure(ctx, title, new Error(message));
}

/** Opens `path` here when this window is untouched, else in a new window. */
export async function openPath(ctx: FileContext, path: string): Promise<boolean> {
  if (!untouched(ctx)) {
    launchApp('sheets', { path });
    return true;
  }
  try {
    const opened = await loadWorkbook(path, ctx.formats);
    const as = openedAs(path);
    show(ctx, opened, as.path, as.name);
    return true;
  } catch (error) {
    await alertProblem(ctx, error, path);
    return false;
  }
}

/** File › Open › Browse (Ctrl+O): asks for a workbook and opens it. */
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

const wanted = (name: string) => isExcelFile(name) || isTextFile(name);

/** Whether a drag over the window carries files it could open. */
export const canDrop = (data: DataTransfer): boolean => carriesFiles(data);

/**
 * Opens the workbooks dropped on the window: the first here when it's
 * untouched, the rest each in a window of its own. Returns whether the
 * drop was File's.
 */
export function dropFiles(ctx: FileContext, data: DataTransfer): boolean {
  if (!carriesFiles(data)) return false;
  const paths = draggedPaths(data);
  if (paths) {
    void (async () => {
      for (const path of paths.filter(wanted)) await openPath(ctx, path);
    })();
    return true;
  }
  // Host files are only readable during the drop event, so take them now; they
  // are copied into Documents, as a browser keeps downloads, and open from there.
  const files = [...data.files].filter((file) => wanted(file.name));
  if (!files.length) return true;
  void (async () => {
    for (const path of await importFiles(files, documentsFolder())) await openPath(ctx, path);
  })();
  return true;
}

/** File › New › Blank workbook: a new window, as Excel opens one. */
export function newWorkbook(args?: Record<string, unknown>): void {
  launchApp('sheets', args);
}

/** A template's new workbook takes its name, numbered as Excel does: "Invoice1". */
export const templateBookName = (template: Template): string => `${template.name}1`;

/** File › New › a template: here when the window is untouched, else in a new window. */
export function newFromTemplate(ctx: FileContext, template: Template): void {
  if (!untouched(ctx)) {
    launchApp('sheets', { template: template.id });
    return;
  }
  show(ctx, { workbook: template.build(), recalculate: true }, null, templateBookName(template));
}

/** File › Close: closes the window, asking about unsaved changes first. */
export function closeWorkbook(ctx: FileContext): void {
  void useWindowsStore.getState().requestClose(ctx.windowId);
}
