/**
 * Per-book state: where you are, bookmarks, highlights. Kept in IndexedDB
 * under an id that follows a book through a rename (see library/identity.ts).
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

import {
  emptyBookState,
  type BookLocation,
  type BookState,
  type Bookmark,
  type Highlight,
  type PdfView,
} from './types';

/** How far through a book counts as having finished it. */
const FINISHED_AT = 0.985;

interface BooksStore {
  books: Record<string, BookState>;
  markOpened: (id: string) => void;
  setLocation: (id: string, location: BookLocation, progress: number) => void;
  toggleFavourite: (id: string) => void;
  setFinished: (id: string, finished: boolean) => void;
  addBookmark: (id: string, bookmark: Bookmark) => void;
  removeBookmark: (id: string, bookmarkId: string) => void;
  addHighlight: (id: string, highlight: Highlight) => void;
  updateHighlight: (
    id: string,
    highlightId: string,
    change: Partial<Pick<Highlight, 'color' | 'note'>>,
  ) => void;
  removeHighlight: (id: string, highlightId: string) => void;
  setPdfView: (id: string, view: PdfView) => void;
}

export const useBooksStore = create<BooksStore>()(
  persist(
    (set) => {
      const patch = (id: string, change: (book: BookState) => Partial<BookState>) => {
        set((state) => {
          const book = state.books[id] ?? emptyBookState();
          return { books: { ...state.books, [id]: { ...book, ...change(book) } } };
        });
      };
      return {
        books: {},
        markOpened: (id) => {
          patch(id, () => ({ lastOpened: Date.now() }));
        },
        setLocation: (id, location, progress) => {
          patch(id, (book) => ({
            location,
            progress,
            finished: book.finished || progress >= FINISHED_AT,
          }));
        },
        toggleFavourite: (id) => {
          patch(id, (book) => ({ favourite: !book.favourite }));
        },
        setFinished: (id, finished) => {
          patch(id, () => ({ finished }));
        },
        addBookmark: (id, bookmark) => {
          patch(id, (book) => ({ bookmarks: [...book.bookmarks, bookmark] }));
        },
        removeBookmark: (id, bookmarkId) => {
          patch(id, (book) => ({
            bookmarks: book.bookmarks.filter((b) => b.id !== bookmarkId),
          }));
        },
        addHighlight: (id, highlight) => {
          patch(id, (book) => ({ highlights: [...book.highlights, highlight] }));
        },
        updateHighlight: (id, highlightId, change) => {
          patch(id, (book) => ({
            highlights: book.highlights.map((h) =>
              h.id === highlightId ? { ...h, ...change } : h,
            ),
          }));
        },
        removeHighlight: (id, highlightId) => {
          patch(id, (book) => ({
            highlights: book.highlights.filter((h) => h.id !== highlightId),
          }));
        },
        setPdfView: (id, pdfView) => {
          patch(id, () => ({ pdfView }));
        },
      };
    },
    {
      name: 'nimbus.books.state',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({ books: state.books }),
    },
  ),
);

const EMPTY = emptyBookState();

/** One book's state; a stable empty one until there is anything to remember. */
export function useBookState(id: string | null): BookState {
  return useBooksStore((state) => (id ? (state.books[id] ?? EMPTY) : EMPTY));
}

/** Resolves once what was saved has loaded, which IndexedDB does not do at once. */
export function booksHydrated(): Promise<void> {
  if (useBooksStore.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = useBooksStore.persist.onFinishHydration(() => {
      stop();
      resolve();
    });
  });
}
