import { useEffect, useRef, useState } from 'react';

import { coverUrl, generatedCover } from '@/system/books/covers';
import type { FileEntry } from '@/system/fs';

/** A book's cover, asked for only once its card nears the screen. */
export function useCover(entry: FileEntry | undefined, title: string, author: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [state, setState] = useState<{ path: string; url: string | null; done: boolean } | null>(
    null,
  );
  const path = entry?.path ?? null;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([seen]) => {
        if (seen?.isIntersecting) setNear(true);
      },
      { rootMargin: '400px' },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!near || !entry) return;
    const controller = new AbortController();
    let url: string | null = null;
    coverUrl(entry, controller.signal)
      .then((found) => {
        url = found;
        if (controller.signal.aborted) {
          if (found) URL.revokeObjectURL(found);
          return;
        }
        setState({ path: entry.path, url: found, done: true });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ path: entry.path, url: null, done: true });
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
    // The file, not the object holding it: rescans make new objects for the same file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, path, entry?.mtime]);

  const current = state?.path === path ? state : null;
  const image = current?.url ?? (current?.done ? generatedCover(title, author || undefined) : null);
  return [ref, image] as const;
}
