import { useEffect, useState } from 'react';

import { fs, type FileEntry } from '@/system/fs';
import { typeOfEntry } from '@/system/fs/types';

/** Larger images are not read just to draw a thumbnail. */
const MAX_BYTES = 12 * 1024 * 1024;

const cache = new Map<string, string>();

function key(entry: FileEntry): string {
  return `${entry.path}:${entry.mtime}:${entry.size}`;
}

/** Object URLs for image files, loaded lazily and cached across views. */
export function useThumbnails(entries: FileEntry[]): Map<string, string> {
  const [, setVersion] = useState(0);

  useEffect(() => {
    const run = { cancelled: false };
    const images = entries.filter(
      (entry) =>
        typeOfEntry(entry).category === 'image' &&
        entry.size <= MAX_BYTES &&
        !cache.has(key(entry)),
    );
    void (async () => {
      for (const entry of images) {
        if (run.cancelled) return;
        try {
          const data = await fs.read(entry.path);
          const url = URL.createObjectURL(new Blob([data], { type: typeOfEntry(entry).mime }));
          cache.set(key(entry), url);
          setVersion((v) => v + 1);
        } catch {
          // Unreadable images simply keep their generic icon.
        }
      }
    })();
    return () => {
      run.cancelled = true;
    };
  }, [entries]);

  const result = new Map<string, string>();
  for (const entry of entries) {
    const url = cache.get(key(entry));
    if (url) result.set(entry.path, url);
  }
  return result;
}
