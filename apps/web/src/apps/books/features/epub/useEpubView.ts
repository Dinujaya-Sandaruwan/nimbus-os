/** Owns the page layout for an open book, across layout changes, resizes and theme changes. */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';

import type { EpubBook } from '../../shared/epub/book';
import { describeBookError } from '../../shared/errors';
import { usePrefs } from '../../shared/prefs';
import { useBooksStore } from '../../shared/store';
import type { ReaderTheme } from '../../shared/themes';
import type { EpubLocation } from '../../shared/types';

import type { BookFrame, FrameHandlers } from './frame';
import { PagedView } from './PagedView';
import { ScrollView } from './ScrollView';
import { whereabouts, type Whereabouts } from './stats';
import type { BookView, Target } from './view';

export interface Place extends Whereabouts {
  location: EpubLocation;
  progress: number;
}

interface Options {
  id: string;
  book: EpubBook;
  viewRef: RefObject<BookView | null>;
  hostRef: RefObject<HTMLDivElement | null>;
  theme: ReaderTheme;
  handlers: FrameHandlers;
  onFrame: (frame: BookFrame) => void;
  onPlace: (place: Place) => void;
}

function targetOf(location: EpubLocation): Target {
  return {
    spine: location.spine,
    path: location.path || undefined,
    offset: location.offset,
    fraction: location.fraction,
  };
}

export function useEpubView({ id, book, viewRef, hostRef, theme, handlers, onFrame, onPlace }: Options) {
  const [ready, setReady] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [chapterError, setChapterError] = useState<{ title: string; message: string } | null>(null);
  const layout = usePrefs((state) => state.layout);
  const mode = layout === 'scroll' && !book.info.fixedLayout ? 'scroll' : 'paged';
  const font = usePrefs((state) => state.font);
  const fontSize = usePrefs((state) => state.fontSize);
  const lineHeight = usePrefs((state) => state.lineHeight);
  const margin = usePrefs((state) => state.margin);
  const justify = usePrefs((state) => state.justify);

  const latest = useRef({ theme, onFrame, onPlace });
  useEffect(() => {
    latest.current = { theme, onFrame, onPlace };
  });
  /** Where to start the next view: the saved place at first, then wherever the last one was. */
  const resumeAt = useRef<EpubLocation | null>(null);
  const started = useRef(false);

  const moved = useMemo(
    () => (cause: 'user' | 'layout') => {
      const current = viewRef.current;
      const location = current?.location();
      if (!current || !location) return;
      const progress = book.progressAt(location.spine, location.fraction);
      const about = whereabouts(book, current, location.spine);
      latest.current.onPlace({ location, progress, ...about });
      if (cause === 'user') useBooksStore.getState().setLocation(id, location, progress);
    },
    [book, id, viewRef],
  );

  useEffect(() => {
    const element = hostRef.current;
    if (!element) return;
    if (!started.current) {
      started.current = true;
      const saved = useBooksStore.getState().books[id]?.location;
      resumeAt.current = saved?.kind === 'epub' ? saved : null;
    }
    const made: BookView =
      mode === 'scroll'
        ? new ScrollView(element, context())
        : new PagedView(element, context());
    viewRef.current = made;
    const start = resumeAt.current;
    const target: Target = start ? targetOf(start) : { spine: book.neighbour(-1, 1) ?? 0 };
    void made.show(target).then(() => {
      if (viewRef.current === made) setReady(true);
    });
    return () => {
      resumeAt.current = made.location() ?? resumeAt.current;
      made.destroy();
      if (viewRef.current === made) viewRef.current = null;
    };

    function context() {
      return {
        book,
        prefs: () => usePrefs.getState(),
        theme: () => latest.current.theme,
        handlers,
        onFrame: (frame: BookFrame) => {
          latest.current.onFrame(frame);
        },
        onMoved: moved,
        onError: (error: unknown) => {
          setChapterError(describeBookError(error));
          setReady(true);
        },
        reducedMotion: () =>
          document.documentElement.dataset.reduceMotion === 'true' ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      };
    }
  }, [book, handlers, hostRef, id, mode, moved, viewRef]);

  // Anything that changes how text lays out keeps the same words on screen.
  useEffect(() => {
    viewRef.current?.relayout();
  }, [font, fontSize, lineHeight, margin, justify, layout, theme, viewRef]);

  useEffect(() => {
    const element = hostRef.current;
    if (!element) return;
    let frame = 0;
    let lastWidth = element.clientWidth;
    let lastHeight = element.clientHeight;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === lastWidth && element.clientHeight === lastHeight) return;
      lastWidth = element.clientWidth;
      lastHeight = element.clientHeight;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        viewRef.current?.relayout();
      });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [hostRef, viewRef]);

  /** Goes somewhere, telling the reader while a chapter is still loading. */
  const go = useMemo(
    () => async (target: Target) => {
      setChapterError(null);
      setNavigating(true);
      try {
        await viewRef.current?.show(target);
      } finally {
        setNavigating(false);
      }
    },
    [viewRef],
  );

  return { ready, navigating, chapterError, go };
}
