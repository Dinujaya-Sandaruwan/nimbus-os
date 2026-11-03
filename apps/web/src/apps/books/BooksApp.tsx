/** Books: a library of the books in ~/Books and readers for what's opened from it. */
import { BookX } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { showOpenDialog } from '@/stores/file-dialogs';
import { isBook } from '@/system/books/covers';

import { EpubReader } from './features/epub/EpubReader';
import { openEpub } from './features/epub/open';
import { openPdf, type PdfBook } from './features/pdf/open';
import { PdfReader } from './features/pdf/PdfReader';
import { useBookIndex, type BookRecord } from './features/library/index-store';
import { LibraryView } from './features/library/LibraryView';
import type { ShelfBook } from './features/library/sort';
import { recordFile, useLibrary } from './features/library/useLibrary';
import type { EpubBook } from './shared/epub/book';
import chrome from './shared/chrome.module.css';
import { BookErrorBoundary } from './shared/ErrorBoundary';
import { describeBookError } from './shared/errors';
import { booksHydrated } from './shared/store';
import { zoomClose, zoomOpen } from './shared/reader/motion';
import { useReaderTheme } from './shared/reader/useReaderTheme';
import { themeTokens } from './shared/themes';
import { MessageScreen, Spinner } from './shared/ui';
import { useDelayed } from './shared/usePending';

type Open = { format: 'epub'; id: string; book: EpubBook } | { format: 'pdf'; id: string; book: PdfBook };

function Failure({ error, onBack }: { error: unknown; onBack: () => void }) {
  const { title, message } = describeBookError(error);
  const theme = useReaderTheme();
  return (
    <div className={chrome.reader} style={themeTokens(theme)}>
      <MessageScreen
        icon={<BookX size={28} />}
        title={title}
        message={message}
        action={{ label: 'Back to Library', onClick: onBack }}
      />
    </div>
  );
}

function Opening({ name }: { name: string }) {
  const theme = useReaderTheme();
  const show = useDelayed(true);
  return (
    <div className={chrome.reader} style={themeTokens(theme)} aria-busy="true">
      <div className={chrome.openingScreen}>
        {show && (
          <>
            <Spinner size={22} />
            <span>Opening {name}</span>
          </>
        )}
      </div>
    </div>
  );
}

/** The shelf's entries in the menu bar. They go when a book opens, which brings its own. */
function LibraryMenus({ onOpenFile }: { onOpenFile: () => void }) {
  const win = useWindow();
  const menus = useMemo<MenuBarMenu[]>(
    () => [{ label: 'File', entries: [{ label: 'Open Book…', onSelect: onOpenFile }] }],
    [onOpenFile],
  );
  useAppMenus(win.id, menus);
  return null;
}

function closeBook(open: Open | null): void {
  open?.book.dispose();
}

/** Where a book's cover is on the shelf, if it's there. */
function coverOf(shelf: HTMLElement | null, id: string, clicked: HTMLElement | null): HTMLElement | null {
  if (clicked?.isConnected) return clicked;
  return shelf?.querySelector<HTMLElement>(`[data-book-card="${CSS.escape(id)}"] button`) ?? null;
}

function Books({ args }: { args: AppProps['args'] }) {
  const win = useWindow();
  const library = useLibrary();
  const [open, setOpen] = useState<Open | null>(null);
  const [opening, setOpening] = useState<{ id: string | null; name: string } | null>(() =>
    args?.path ? { id: null, name: args.path.split('/').pop() ?? 'book' } : null,
  );
  const [failure, setFailure] = useState<unknown>(null);
  const [failed, setFailed] = useState(false);
  const [shelfCovered, setShelfCovered] = useState(false);
  const busy = useRef(false);
  const leaving = useRef(false);
  const current = useRef<Open | null>(null);
  const shelf = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const refocus = useRef<string | null>(null);
  // The shelf behind an open book stays exactly as it was, and doesn't redraw with each page.
  const [heldLibrary, setHeldLibrary] = useState(library);
  if (!open && heldLibrary !== library) setHeldLibrary(library);

  useEffect(() => {
    current.current = open;
  }, [open]);
  useEffect(
    () => () => {
      closeBook(current.current);
    },
    [],
  );

  const load = useCallback(async (record: BookRecord) => {
    await booksHydrated();
    if (record.format === 'pdf') {
      const book = await openPdf(record.path);
      useBookIndex.getState().setMetadata(record.id, book.title, book.author);
      setOpen({ format: 'pdf', id: record.id, book });
      return;
    }
    const book = await openEpub(record.path);
    useBookIndex.getState().setMetadata(record.id, book.title, book.author);
    setOpen({ format: 'epub', id: record.id, book });
  }, []);

  const start = useCallback(
    async (name: string, id: string | null, work: () => Promise<void>) => {
      if (busy.current) return;
      busy.current = true;
      setOpening({ id, name });
      setFailed(false);
      try {
        await work();
      } catch (error) {
        setFailure(error);
        setFailed(true);
      } finally {
        busy.current = false;
        setOpening(null);
      }
    },
    [],
  );

  const openPath = useCallback(
    (path: string) => {
      origin.current = null;
      return start(path.split('/').pop() ?? 'book', null, async () => {
        const { record } = await recordFile(path);
        await load(record);
      });
    },
    [load, start],
  );

  // A file opened from elsewhere goes straight to its reader.
  const initial = useRef(args?.path);
  useEffect(() => {
    const path = initial.current;
    if (!path) return;
    initial.current = undefined;
    void openPath(path);
  }, [openPath]);

  const onOpen = useCallback(
    (book: ShelfBook, from: HTMLElement) => {
      origin.current = from;
      void start(book.title, book.id, () => load(book));
    },
    [load, start],
  );

  // The book grows out of its cover, and the shelf rests once it's covered.
  const openId = open?.id;
  useLayoutEffect(() => {
    if (!openId || !layer.current) return;
    const element = layer.current;
    zoomOpen(element, coverOf(shelf.current, openId, origin.current));
    const timer = setTimeout(() => {
      setShelfCovered(true);
    }, 400);
    return () => {
      clearTimeout(timer);
    };
  }, [openId]);

  // Focus returns once the shelf has stopped being inert, which needs the close to have committed.
  useLayoutEffect(() => {
    if (openId) return;
    // A book opened from elsewhere only joins the shelf now, as this commit redraws it.
    const left = refocus.current;
    const cover = left ? coverOf(shelf.current, left, origin.current) : null;
    cover?.focus({ preventScroll: true });
    refocus.current = null;
  }, [openId]);

  const backToLibrary = useCallback(() => {
    const leavingBook = current.current;
    if (leaving.current) return;
    leaving.current = true;
    setFailed(false);
    setFailure(null);
    setShelfCovered(false);
    win.setTitle('Books');
    const cover = leavingBook ? coverOf(shelf.current, leavingBook.id, origin.current) : null;
    const scroller = cover?.closest('[data-shelf-scroll]');
    // Only move the shelf if the book has gone out of sight, as after a resize.
    if (cover && scroller) {
      const box = scroller.getBoundingClientRect();
      const rect = cover.getBoundingClientRect();
      if (rect.bottom < box.top || rect.top > box.bottom) cover.scrollIntoView({ block: 'center' });
    }
    const finish = () => {
      closeBook(leavingBook);
      refocus.current = leavingBook?.id ?? null;
      setOpen(null);
      leaving.current = false;
    };
    const element = layer.current;
    if (element && leavingBook) void zoomClose(element, cover).then(finish);
    else finish();
  }, [win]);

  const onOpenFile = useCallback(() => {
    void showOpenDialog({ windowId: win.id, accept: isBook }).then((path) => {
      if (path) void openPath(path);
    });
  }, [openPath, win.id]);

  return (
    <>
      <div
        ref={shelf}
        className={chrome.shelfLayer}
        data-covered={shelfCovered || undefined}
        inert={open !== null || failed || opening?.id === null}
      >
        <LibraryView
          library={heldLibrary}
          openingId={opening?.id ?? null}
          onOpen={onOpen}
          onOpenFile={onOpenFile}
        />
      </div>
      {!open && <LibraryMenus onOpenFile={onOpenFile} />}
      {open && !failed && (
        <div ref={layer} className={chrome.readerLayer}>
          <BookErrorBoundary
            fallback={(error, reset) => (
              <Failure
                error={error}
                onBack={() => {
                  reset();
                  backToLibrary();
                }}
              />
            )}
          >
            {open.format === 'epub' ? (
              <EpubReader key={open.id} id={open.id} book={open.book} onClose={backToLibrary} />
            ) : (
              <PdfReader key={open.id} id={open.id} book={open.book} onClose={backToLibrary} />
            )}
          </BookErrorBoundary>
        </div>
      )}
      {failed && (
        <div className={chrome.readerLayer}>
          <Failure error={failure} onBack={backToLibrary} />
        </div>
      )}
      {opening?.id === null && (
        <div className={chrome.readerLayer}>
          <Opening name={opening.name} />
        </div>
      )}
    </>
  );
}

export default function BooksApp({ args }: AppProps) {
  return (
    <BookErrorBoundary
      fallback={(error, reset) => <Failure error={error} onBack={reset} />}
    >
      <Books args={args} />
    </BookErrorBoundary>
  );
}
