/**
 * Offline media: items whose file has been moved, renamed or deleted.
 * Files are checked when the project changes and again whenever a folder
 * holding one of them changes.
 */
import { useEffect, useMemo, useState } from 'react';

import { fs, fsEvents } from '@/system/fs';
import { dirname } from '@/system/fs/paths';

import type { Id, Project } from '../../shared/model/types';

/** The media files the project links to, sorted, as one string to compare cheaply. */
function mediaPaths(project: Project): string {
  const paths = new Set<string>();
  for (const item of Object.values(project.items)) if (item.kind === 'media') paths.add(item.path);
  return [...paths].sort().join('\n');
}

/** Paths among `paths` that don't exist. */
async function missing(paths: string[]): Promise<Set<string>> {
  const found = await Promise.all(paths.map((path) => fs.stat(path).catch(() => null)));
  return new Set(paths.filter((_, i) => !found[i]));
}

/** The ids of media items whose files are missing. */
export function useOfflineItems(project: Project): ReadonlySet<Id> {
  const key = mediaPaths(project);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const paths = key ? key.split('\n') : [];
    const folders = [...new Set(paths.map(dirname))];
    // A folder moving takes its files with it, so changes above them count too.
    const affects = (dir: string) =>
      folders.some((folder) => folder === dir || folder.startsWith(dir === '/' ? '/' : `${dir}/`));
    let live = true;
    const check = () => {
      void missing(paths).then((result) => {
        if (live) setGone(result);
      });
    };
    check();
    const off = fsEvents.on('change', (changes) => {
      if (changes.dirs.some(affects)) check();
    });
    return () => {
      live = false;
      off();
    };
  }, [key]);

  return useMemo(() => {
    const ids = new Set<Id>();
    if (!gone.size) return ids;
    for (const item of Object.values(project.items))
      if (item.kind === 'media' && gone.has(item.path)) ids.add(item.id);
    return ids;
  }, [project, gone]);
}
