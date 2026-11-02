/**
 * New Project, Open, Save, Save As and Revert: moving a project in and out
 * of a `.montage` file.
 */
import { showDialog } from '@/stores/dialogs';
import { showOpenDialog, showSaveDialog } from '@/stores/file-dialogs';
import { fs, type FileEntry } from '@/system/fs';
import { basename, dirname, join } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';

import {
  parseProject,
  PROJECT_EXTENSION,
  serializeProject,
  type ProjectFile,
} from '../../shared/model/file';
import { playerFor } from '../../shared/playback/player';
import { isProjectFile, projectFile, projectName } from '../../shared/store/project-file';
import { isDirty, type Montage, type MontageStore } from '../../shared/store/store';
import { useRecentProjects } from './recent';

const MAX_BYTES = 64 * 1024 * 1024;

/** Projects start out in ~/Videos, beside their footage. */
export function projectsFolder(): string {
  return join(fs.home(), 'Videos');
}

const openable = (entry: FileEntry): boolean =>
  entry.type === 'directory' || isProjectFile(entry.name);

async function alert(windowId: string, title: string, error: unknown): Promise<void> {
  await showDialog({
    title,
    message: error instanceof Error ? error.message : String(error),
    windowId,
    buttons: [{ label: 'OK', value: undefined, role: 'default' }],
  });
}

/** A window with nothing done in it yet, which can take a project instead of opening another. */
const untouched = (state: Montage) => !state.path && !isDirty(state) && state.history.index === 0;

export async function readProjectFile(path: string): Promise<ProjectFile> {
  const entry = await fs.stat(path);
  if (!entry) throw new Error('The file no longer exists.');
  if (entry.size > MAX_BYTES) throw new Error('This file is too large to be a Montage project.');
  return parseProject(await fs.readText(path));
}

/** Opens the project at `path` in this window, replacing what's there. */
export async function loadProject(
  store: MontageStore,
  windowId: string,
  path: string,
): Promise<boolean> {
  try {
    store.getState().set({ status: `Opening ${basename(path)}…` });
    const file = await readProjectFile(path);
    playerFor(store).stop();
    store.getState().load(file, path, projectName(path));
    store.getState().set({ status: null });
    useRecentProjects.getState().add(path);
    return true;
  } catch (error) {
    store.getState().set({ status: null });
    // A project that's gone stops being offered in Open Recent.
    if (!(await fs.stat(path).catch(() => null))) useRecentProjects.getState().remove(path);
    await alert(windowId, `“${basename(path)}” couldn’t be opened.`, error);
    return false;
  }
}

/** Opens `path` here if this window is untouched, else in a new window. */
export async function openProjectAt(
  store: MontageStore,
  windowId: string,
  path: string,
): Promise<void> {
  if (store.getState().path === path) return;
  if (untouched(store.getState())) await loadProject(store, windowId, path);
  else launchApp('montage', { path });
}

export async function openProject(store: MontageStore, windowId: string): Promise<void> {
  const { path } = store.getState();
  const target = await showOpenDialog({
    windowId,
    directory: path ? dirname(path) : projectsFolder(),
    accept: openable,
    title: 'Open Project',
  });
  if (target) await openProjectAt(store, windowId, target);
}

/** Writes the project to `path`; false if it couldn't. */
export async function writeProject(
  store: MontageStore,
  windowId: string,
  path: string,
): Promise<boolean> {
  const state = store.getState();
  const { project } = state;
  try {
    state.set({ status: `Saving ${basename(path)}…` });
    await fs.write(path, serializeProject(projectFile(state)));
    // Edits made while writing still count as unsaved.
    const now = store.getState();
    if (now.project === project) now.markSaved(path, projectName(path));
    else now.set({ path, name: projectName(path) });
    store.getState().set({ status: `Saved ${basename(path)}.` });
    useRecentProjects.getState().add(path);
    return true;
  } catch (error) {
    store.getState().set({ status: null });
    await alert(windowId, `“${basename(path)}” couldn’t be saved.`, error);
    return false;
  }
}

export async function saveProjectAs(store: MontageStore, windowId: string): Promise<boolean> {
  const { path, name } = store.getState();
  const target = await showSaveDialog({
    windowId,
    directory: path ? dirname(path) : projectsFolder(),
    defaultName: `${name}.${PROJECT_EXTENSION}`,
    title: 'Save Project As',
  });
  if (!target) return false;
  return writeProject(
    store,
    windowId,
    isProjectFile(target) ? target : `${target}.${PROJECT_EXTENSION}`,
  );
}

export async function saveProject(store: MontageStore, windowId: string): Promise<boolean> {
  const { path } = store.getState();
  return path ? writeProject(store, windowId, path) : saveProjectAs(store, windowId);
}

/** Asks about unsaved changes; true when it's fine to go on. */
export async function confirmDiscard(store: MontageStore, windowId: string): Promise<boolean> {
  const state = store.getState();
  if (!isDirty(state)) return true;
  const choice = await showDialog({
    title: `Do you want to save the changes you made to “${state.name}”?`,
    message: 'Your changes will be lost if you don’t save them.',
    windowId,
    buttons: [
      { label: 'Don’t Save', value: 'discard' },
      { label: 'Cancel', value: 'cancel', role: 'cancel' },
      { label: 'Save', value: 'save', role: 'default' },
    ],
  });
  if (choice === 'cancel') return false;
  if (choice === 'save') return saveProject(store, windowId);
  return true;
}

/** Goes back to the project as last saved, after asking. */
export async function revertProject(store: MontageStore, windowId: string): Promise<void> {
  const { path, name } = store.getState();
  if (!path || !isDirty(store.getState())) return;
  const choice = await showDialog({
    title: `Revert “${name}” to the last saved version?`,
    message: 'The changes since you last saved will be lost.',
    windowId,
    buttons: [
      { label: 'Cancel', value: 'cancel', role: 'cancel' },
      { label: 'Revert', value: 'revert', role: 'default' },
    ],
  });
  if (choice === 'revert') await loadProject(store, windowId, path);
}
