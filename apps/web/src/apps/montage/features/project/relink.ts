/**
 * Link Media: points offline items at a file's new place. Relinking one
 * file also finds the other missing files that sat beside it, if they
 * turn up beside the new one, as Premiere's "Relink others automatically"
 * does.
 */
import { basename, dirname, join } from '@/system/fs/paths';

import type { Id, MediaInfo, Project } from '../../shared/model/types';

/** The folder of the file imported last, where the next one most likely is. */
export function lastMediaFolder(project: Project): string | undefined {
  const media = Object.values(project.items).filter((item) => item.kind === 'media');
  const last = media.at(-1);
  return last && dirname(last.path);
}

/** Points every item that used `from` at `to`, with what probing `to` found. */
export function relinkPath(project: Project, from: string, to: string, info: MediaInfo): Project {
  let items: Project['items'] | null = null;
  for (const item of Object.values(project.items)) {
    if (item.kind !== 'media' || item.path !== from) continue;
    items ??= { ...project.items };
    items[item.id] = { ...item, path: to, info };
  }
  return items ? { ...project, items } : project;
}

/**
 * Where to look for the other offline files once `from` was found at `to`:
 * files from the same folder, under the same name in the new folder.
 */
export function siblingGuesses(
  project: Project,
  offline: ReadonlySet<Id>,
  from: string,
  to: string,
): { from: string; to: string }[] {
  const oldDir = dirname(from);
  const newDir = dirname(to);
  if (oldDir === newDir && basename(from) === basename(to)) return [];
  const guesses = new Map<string, string>();
  for (const id of offline) {
    const item = project.items[id];
    if (item?.kind !== 'media' || item.path === from || dirname(item.path) !== oldDir) continue;
    guesses.set(item.path, join(newDir, basename(item.path)));
  }
  return [...guesses].map(([path, guess]) => ({ from: path, to: guess }));
}
