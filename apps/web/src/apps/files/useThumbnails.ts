import { useEffect, useRef, useState, type RefObject } from 'react';

import { bookFromName, coverUrl, generatedCover } from '@/system/books/covers';
import { fs, type FileEntry } from '@/system/fs';
import { dirname, join } from '@/system/fs/paths';
import { typeOfEntry } from '@/system/fs/types';

/** Larger images are not read just to draw a thumbnail. */
const MAX_BYTES = 12 * 1024 * 1024;

const cache = new Map<string, string>();

/** Found covers, like the thumbnails above: kept for the session, across views. */
const covers = new Map<string, string>();

/** Covers load a little before they are scrolled to. */
const COVER_MARGIN = '300px';

function key(entry: FileEntry): string {
  return `${entry.path}:${entry.mtime}:${entry.size}`;
}

/** The file holding a thumbnail: an image itself, or a video's poster beside it, if any. */
function pictureOf(entry: FileEntry): string | null {
  const { category } = typeOfEntry(entry);
  if (category === 'image') return entry.size <= MAX_BYTES ? entry.path : null;
  if (category !== 'video') return null;
  const stem = entry.name.replace(/\.[^.]+$/, '');
  return join(dirname(entry.path), '.meta', `${stem}.jpg`);
}

/** Object URLs for image files and video posters, loaded lazily and cached across views. */
export function useThumbnails(entries: FileEntry[]): Map<string, string> {
  const [, setVersion] = useState(0);

  useEffect(() => {
    const run = { cancelled: false };
    const images = entries.filter((entry) => pictureOf(entry) && !cache.has(key(entry)));
    void (async () => {
      for (const entry of images) {
        if (run.cancelled) return;
        try {
          const picture = pictureOf(entry);
          if (!picture) continue;
          const isImage = picture === entry.path;
          const data = await fs.read(picture);
          const type = isImage ? typeOfEntry(entry).mime : 'image/jpeg';
          const url = URL.createObjectURL(new Blob([data], { type }));
          cache.set(key(entry), url);
          setVersion((v) => v + 1);
        } catch {
          // Unreadable images, and videos with no poster, simply keep their generic icon.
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

function generatedFor(entry: FileEntry): string {
  const { title, author } = bookFromName(entry.name);
  return generatedCover(title, author);
}

/**
 * A book's cover once `slot` is near the view: a shelf only reads the covers it shows. Null
 * until then. A book with no cover of its own gets a generated one.
 */
export function useCover(entry: FileEntry, slot: RefObject<HTMLElement | null>): string | null {
  const id = key(entry);
  const [found, setFound] = useState<{ id: string; url: string } | null>(null);
  const finished = useRef<string | null>(null);

  useEffect(() => {
    if (covers.has(id) || finished.current === id) return undefined;
    const search = new AbortController();
    const { signal } = search;

    const load = () => {
      void coverUrl(entry, signal)
        .catch(() => null)
        .then((url) => {
          if (signal.aborted) {
            if (url) URL.revokeObjectURL(url);
            return;
          }
          finished.current = id;
          if (!url) {
            setFound({ id, url: generatedFor(entry) });
            return;
          }
          // Two views can look for one book at once; each search makes its own URL.
          const known = covers.get(id);
          if (known) URL.revokeObjectURL(url);
          else covers.set(id, url);
          setFound({ id, url: known ?? url });
        });
    };

    const element = slot.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      load();
      return () => search.abort();
    }
    const observer = new IntersectionObserver(
      (changes) => {
        if (changes.some((change) => change.isIntersecting)) {
          observer.disconnect();
          load();
        }
      },
      { scrollMargin: COVER_MARGIN },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      search.abort();
    };
  }, [entry, id, slot]);

  return covers.get(id) ?? (found?.id === id ? found.url : null);
}
