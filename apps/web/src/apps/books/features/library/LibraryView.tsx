import {
  ArrowDownUp,
  BookOpen,
  Check,
  ChevronDown,
  FolderOpen,
  Library as LibraryIcon,
  Search,
  X,
} from 'lucide-react';
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';

import { useWindow } from '@/shell/window/WindowContext';

import { usePrefs, type LibraryFilter, type LibrarySort } from '../../shared/prefs';
import { useBooksStore } from '../../shared/store';
import { MessageScreen, Spinner } from '../../shared/ui';

import { BookCard } from './BookCard';
import styles from './Library.module.css';
import { arrangeShelf, continueReading, holdOrder, type ShelfBook } from './sort';
import type { LibraryState } from './useLibrary';

const FILTERS: { value: LibraryFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'reading', label: 'Reading' },
  { value: 'finished', label: 'Finished' },
  { value: 'favourites', label: 'Favourites' },
];

const SORTS: { value: LibrarySort; label: string }[] = [
  { value: 'recent', label: 'Recently read' },
  { value: 'title', label: 'Title' },
  { value: 'author', label: 'Author' },
  { value: 'progress', label: 'Progress' },
];

const CARD_MIN = 148;

interface Props {
  library: LibraryState;
  openingId: string | null;
  onOpen: (book: ShelfBook, from: HTMLElement) => void;
  onOpenFile: () => void;
}

function SortMenu() {
  const sort = usePrefs((state) => state.sort);
  const setPrefs = usePrefs((state) => state.set);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: globalThis.PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => {
      window.removeEventListener('pointerdown', close);
    };
  }, [open]);
  const label = SORTS.find((item) => item.value === sort)?.label ?? '';
  return (
    <div className={styles.sort} ref={ref}>
      <button
        type="button"
        className={styles.sortButton}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <ArrowDownUp size={13} />
        <span>{label}</span>
        <ChevronDown size={12} />
      </button>
      {open && (
        <div className={styles.sortMenu} role="menu">
          {SORTS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="menuitemradio"
              aria-checked={item.value === sort}
              className={styles.sortItem}
              onClick={() => {
                setPrefs({ sort: item.value });
                setOpen(false);
              }}
            >
              <span className={styles.sortCheck}>
                {item.value === sort && <Check size={13} strokeWidth={2.5} />}
              </span>
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Rows of books on a shelf, as many to a row as the window has room for. */
function Shelf({
  books,
  columns,
  library,
  openingId,
  onOpen,
}: {
  books: ShelfBook[];
  columns: number;
  library: LibraryState;
  openingId: string | null;
  onOpen: (book: ShelfBook, from: HTMLElement) => void;
}) {
  const toggleFavourite = useBooksStore((state) => state.toggleFavourite);
  const rows = useMemo(() => {
    const out: ShelfBook[][] = [];
    for (let i = 0; i < books.length; i += columns) out.push(books.slice(i, i + columns));
    return out;
  }, [books, columns]);
  return (
    <>
      {rows.map((row, index) => (
        <div
          key={index}
          className={styles.shelfRow}
          style={{ gridTemplateColumns: `repeat(${String(columns)}, minmax(0, 1fr))` }}
        >
          {row.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              entry={library.entries.get(book.id)}
              opening={openingId === book.id}
              onOpen={onOpen}
              onFavourite={(target) => {
                toggleFavourite(target.id);
              }}
            />
          ))}
        </div>
      ))}
    </>
  );
}

export const LibraryView = memo(function LibraryView({ library, openingId, onOpen, onOpenFile }: Props) {
  const win = useWindow();
  const filter = usePrefs((state) => state.filter);
  const sort = usePrefs((state) => state.sort);
  const setPrefs = usePrefs((state) => state.set);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(5);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = (entry?.contentRect.width ?? 800) - 64;
      setColumns(Math.max(2, Math.floor((width + 28) / (CARD_MIN + 28))));
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  // A book moves up the shelf when it's opened, but not while you're away: you come back to the
  // shelf as you left it. Changing what's shown rearranges it again.
  const [held, setHeld] = useState<{ key: string; ids: string[] } | null>(null);
  const key = `${filter}|${sort}|${deferredQuery}`;
  const arranged = useMemo(() => {
    const fresh = arrangeShelf(library.books, filter, sort, deferredQuery);
    return held?.key === key ? holdOrder(fresh, held.ids) : fresh;
  }, [library.books, filter, sort, deferredQuery, held, key]);
  const openBook = (book: ShelfBook, from: HTMLElement) => {
    setHeld({ key, ids: arranged.map((item) => item.id) });
    onOpen(book, from);
  };
  const under = useMemo(() => continueReading(library.books), [library.books]);
  const showContinue = under.length > 0 && filter === 'all' && !deferredQuery.trim();

  const onBarPointer = (event: PointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (!target.closest('button, input, [role="menu"]')) win.startDrag(event);
  };

  return (
    <div className={styles.library}>
      <header
        className={styles.bar}
        onPointerDown={onBarPointer}
        onDoubleClick={(event) => {
          if (!(event.target as HTMLElement).closest('button, input')) win.toggleMaximize();
        }}
      >
        <div className={styles.barTitle}>
          <LibraryIcon size={15} />
          Library
        </div>
        <div className={styles.segments} role="tablist" aria-label="Show">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={item.value === filter}
              className={styles.segment}
              onClick={() => {
                setPrefs({ filter: item.value });
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className={styles.barEnd}>
          <label className={styles.search}>
            <Search size={13} />
            <input
              value={query}
              placeholder="Search titles and authors"
              aria-label="Search titles and authors"
              spellCheck={false}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setQuery('');
              }}
            />
            {query && (
              <button
                type="button"
                className={styles.searchClear}
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                }}
              >
                <X size={12} />
              </button>
            )}
          </label>
          <SortMenu />
        </div>
      </header>
      <div className={styles.scroll} ref={scrollRef} data-shelf-scroll>
        {library.loading ? (
          <div className={styles.centre}>
            <Spinner size={24} />
          </div>
        ) : library.books.length === 0 ? (
          <MessageScreen
            icon={<BookOpen size={30} strokeWidth={1.5} />}
            title="No books yet"
            message="Put EPUB and PDF files in the Books folder of your home, or open one from anywhere."
            action={{ label: 'Open a Book…', icon: <FolderOpen size={14} />, onClick: onOpenFile }}
          />
        ) : (
          <>
            {showContinue && (
              <section className={styles.section}>
                <h2 className={styles.sectionTitle}>Continue Reading</h2>
                <Shelf
                  books={under.slice(0, columns)}
                  columns={columns}
                  library={library}
                  openingId={openingId}
                  onOpen={openBook}
                />
              </section>
            )}
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>
                {FILTERS.find((item) => item.value === filter)?.label === 'All'
                  ? 'All Books'
                  : FILTERS.find((item) => item.value === filter)?.label}
                <span className={styles.count}>{arranged.length}</span>
              </h2>
              {arranged.length > 0 ? (
                <Shelf
                  books={arranged}
                  columns={columns}
                  library={library}
                  openingId={openingId}
                  onOpen={openBook}
                />
              ) : (
                <p className={styles.none}>
                  {deferredQuery.trim()
                    ? 'No titles or authors match that search.'
                    : filter === 'favourites'
                      ? 'Books you mark with a heart appear here.'
                      : filter === 'finished'
                        ? 'Books you finish appear here.'
                        : 'Books you start appear here.'}
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
});
