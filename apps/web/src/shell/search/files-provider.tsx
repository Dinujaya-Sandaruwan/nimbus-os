import { FileIcon } from '@/icons/files/FileIcon';
import { fuzzyScore } from '@/lib/fuzzy';
import { fs } from '@/system/fs';
import { dirname, displayPath } from '@/system/fs/paths';
import { openPath } from '@/system/open';

import type { SearchProvider, SearchResult } from './types';

/** Wait this long after typing stops before walking the file system. */
const DEBOUNCE_MS = 120;
const LIMIT = 30;

const delay = (ms: number, signal: AbortSignal) =>
  new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(true), ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });

/** Files and folders in the user's home whose names match the query. */
export const filesProvider: SearchProvider = {
  id: 'files',
  async search(query, signal) {
    if (query.length < 2 || !(await delay(DEBOUNCE_MS, signal))) return [];
    const home = fs.home();
    const entries = await fs.search(query, [home], LIMIT);
    return entries.map((entry): SearchResult => ({
      id: `file:${entry.path}`,
      title: entry.name,
      subtitle: displayPath(dirname(entry.path), home),
      icon: <FileIcon entry={entry} size={28} home={home} />,
      category: 'Files',
      // Apps and actions win ties; a file is rarely what a short query means.
      score: Math.max(1, fuzzyScore(query, entry.name) - 100),
      run: () => void openPath(entry.path),
    }));
  },
};
