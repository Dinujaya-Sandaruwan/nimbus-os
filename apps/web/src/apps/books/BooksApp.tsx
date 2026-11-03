/** Books: a library of the books in ~/Books and readers for what's opened from it. */
import { BookX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';

import type { AppProps } from '@/apps/types';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { showOpenDialog } from '@/stores/file-dialogs';
import { isBook } from '@/system/books/covers';

import { EpubReader } from './features/epub/EpubReader';
import { openEpub } from './features/epub/open';
import { useBookIndex, type BookRecord } from './features/library/index-store';
import { LibraryView } from './features/library/LibraryView';
import type { ShelfBook } from './features/library/sort';
import { recordFile, useLibrary } from './features/library/useLibrary';
import type { EpubBook } from './shared/epub/book';
import chrome from './shared/chrome.module.css';
import { BookErrorBoundary } from './shared/ErrorBoundary';
import { describeBookError } from './shared/errors';
import { useReaderTheme } from './shared/reader/useReaderTheme';
import { themeTokens } from './shared/themes';
import { MessageScreen, Spinner } from './shared/ui';
import { useDelayed } from './shared/usePending';

interface Open { format: 'epub'; id: string; book: EpubBook }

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

/** The shelf, with its entries in the menu bar. They go when a book opens, which brings its own. */
function LibraryRoute(props: ComponentProps<typeof LibraryView>) {
  const win = useWindow();
  const { onOpenFile } = props;
  const menus = useMemo<MenuBarMenu[]>(
    () => [{ label: 'File', entries: [{ label: 'Open Book…', onSelect: onOpenFile }] }],
    [onOpenFile],
  );
  useAppMenus(win.id, menus);
  return <LibraryView {...props} />;
}

function closeBook(open: Open | null): void {
  open?.book.dispose();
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
  const busy = useRef(false);
  const current = useRef<Open | null>(null);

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
    (path: string) =>
      start(path.split('/').pop() ?? 'book', null, async () => {
        const { record } = await recordFile(path);
        await load(record);
      }),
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
    (book: ShelfBook) => {
      void start(book.title, book.id, () => load(book));
    },
    [load, start],
  );

  const backToLibrary = useCallback(() => {
    closeBook(open);
    setOpen(null);
    setFailed(false);
    setFailure(null);
    win.setTitle('Books');
  }, [open, win]);

  const onOpenFile = useCallback(() => {
    void showOpenDialog({ windowId: win.id, accept: isBook }).then((path) => {
      if (path) void openPath(path);
    });
  }, [openPath, win.id]);

  if (failed) return <Failure error={failure} onBack={backToLibrary} />;
  if (open?.format === 'epub') {
    return (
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
        <EpubReader key={open.id} id={open.id} book={open.book} onClose={backToLibrary} />
      </BookErrorBoundary>
    );
  }
  if (opening?.id === null) return <Opening name={opening.name} />;
  return (
    <LibraryRoute
      library={library}
      openingId={opening?.id ?? null}
      onOpen={onOpen}
      onOpenFile={onOpenFile}
    />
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
