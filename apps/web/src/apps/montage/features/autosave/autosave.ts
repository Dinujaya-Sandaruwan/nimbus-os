/**
 * Auto Save, as in Premiere: every few minutes a project with unsaved changes
 * is copied to ~/Videos/Montage Auto-Save, keeping the newest few copies.
 * The copies don't count as saving, so the project still asks to be saved.
 */
import { fs } from '@/system/fs';
import { join } from '@/system/fs/paths';

import type { Project } from '../../shared/model/types';
import { PROJECT_EXTENSION, serializeProject } from '../../shared/model/file';
import { usePreferences } from '../../shared/preferences';
import { isProjectFile, projectFile } from '../../shared/store/project-file';
import { isDirty, type MontageState, type MontageStore } from '../../shared/store/store';

export function autosaveFolder(): string {
  return join(fs.home(), 'Videos', 'Montage Auto-Save');
}

const safe = (name: string) => name.replace(/[\\/:;*?"<>|]/g, '-');
const pad = (n: number) => String(n).padStart(2, '0');

/** "Cut--2026-09-29_14-05-09.montage": the project and when, so names sort by age. */
export function autosaveName(name: string, at: Date): string {
  const date = `${String(at.getFullYear())}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  const time = `${pad(at.getHours())}-${pad(at.getMinutes())}-${pad(at.getSeconds())}`;
  return `${safe(name)}--${date}_${time}.${PROJECT_EXTENSION}`;
}

async function ensureFolder(path: string): Promise<void> {
  const parent = join(path, '..');
  if (!(await fs.stat(parent))) await fs.mkdir(parent);
  if (!(await fs.stat(path))) await fs.mkdir(path);
}

/** Deletes all but the newest `keep` auto saves of the project called `name`. */
async function prune(folder: string, name: string, keep: number): Promise<void> {
  const prefix = `${safe(name)}--`;
  const versions = (await fs.list(folder))
    .filter((e) => e.type === 'file' && e.name.startsWith(prefix) && isProjectFile(e.name))
    .map((e) => e.name)
    .sort();
  for (const old of versions.slice(0, Math.max(0, versions.length - keep)))
    await fs.remove(join(folder, old));
}

/** Writes an auto save of the window's project; returns its path. */
export async function autosave(
  state: MontageState,
  keep: number,
  at = new Date(),
): Promise<string> {
  const folder = autosaveFolder();
  await ensureFolder(folder);
  const path = join(folder, autosaveName(state.name, at));
  await fs.write(path, serializeProject(projectFile(state)));
  await prune(folder, state.name, keep);
  return path;
}

/** Auto saves the window's project every `minutes` while it has changes; returns a stop function. */
export function startAutosave(store: MontageStore, minutes: number): () => void {
  let last: Project | null = null;
  let busy = false;
  const tick = async () => {
    const state = store.getState();
    if (busy || !isDirty(state) || state.project === last) return;
    busy = true;
    try {
      await autosave(state, usePreferences.getState().autosaveVersions);
      last = state.project;
      store.getState().set({ status: `Auto-saved ${state.name}.` });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      store.getState().set({ status: `Auto save failed: ${reason}` });
    } finally {
      busy = false;
    }
  };
  const id = setInterval(() => void tick(), minutes * 60_000);
  return () => {
    clearInterval(id);
  };
}
