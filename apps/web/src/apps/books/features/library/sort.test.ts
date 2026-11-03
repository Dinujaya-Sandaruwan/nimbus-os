import { describe, expect, it } from 'vitest';

import { emptyBookState, type BookState } from '../../shared/types';

import { identify, type BookRecord } from './index-store';
import { arrangeShelf, authorKey, continueReading, holdOrder, titleKey, type ShelfBook } from './sort';

const book = (id: string, title: string, author: string, state: Partial<BookState> = {}): ShelfBook => ({
  id,
  path: `/home/user/Books/${id}.epub`,
  name: `${id}.epub`,
  format: 'epub',
  title,
  author,
  size: 1,
  mtime: 1,
  state: { ...emptyBookState(), ...state },
});

const shelf = [
  book('a', 'The Zebra Road', 'Ann Quill', { lastOpened: 5, progress: 0.5 }),
  book('b', 'Amber Hills', 'Tom Baker', { favourite: true }),
  book('c', 'Moss', 'Ida Young', { finished: true, progress: 1, lastOpened: 9 }),
];
const ids = (books: ShelfBook[]) => books.map((b) => b.id).join('');

describe('arrangeShelf', () => {
  it('sorts by title ignoring a leading article', () => {
    expect(titleKey('The Zebra Road')).toBe('Zebra Road');
    expect(ids(arrangeShelf(shelf, 'all', 'title', ''))).toBe('bca');
  });

  it('sorts by family name', () => {
    expect(authorKey('Tom Baker')).toBe('Baker Tom');
    expect(ids(arrangeShelf(shelf, 'all', 'author', ''))).toBe('bac');
  });

  it('sorts by recent and progress', () => {
    expect(ids(arrangeShelf(shelf, 'all', 'recent', ''))).toBe('cab');
    expect(ids(arrangeShelf(shelf, 'all', 'progress', ''))).toBe('cab');
  });

  it('filters by state', () => {
    expect(ids(arrangeShelf(shelf, 'reading', 'title', ''))).toBe('a');
    expect(ids(arrangeShelf(shelf, 'finished', 'title', ''))).toBe('c');
    expect(ids(arrangeShelf(shelf, 'favourites', 'title', ''))).toBe('b');
  });

  it('searches title and author, in any order', () => {
    expect(ids(arrangeShelf(shelf, 'all', 'title', 'quill zebra'))).toBe('a');
    expect(ids(arrangeShelf(shelf, 'all', 'title', 'nothing'))).toBe('');
  });
});

describe('holdOrder', () => {
  const named = (id: string) => ({ id }) as ShelfBook;

  it('keeps books where they were and adds new ones after them', () => {
    const fresh = [named('c'), named('new'), named('a'), named('b')];
    expect(holdOrder(fresh, ['a', 'b', 'c']).map((book) => book.id)).toEqual(['a', 'b', 'c', 'new']);
  });
});

describe('continueReading', () => {
  it('lists unfinished books that have been started', () => {
    expect(ids(continueReading(shelf))).toBe('a');
  });
});

describe('identify', () => {
  const record: BookRecord = {
    id: 'old',
    path: '/b/x.epub',
    name: 'x.epub',
    format: 'epub',
    size: 10,
    mtime: 5,
  };

  it('follows a rename through its size and time', () => {
    const entry = { path: '/b/renamed.epub', size: 10, mtime: 5 };
    expect(identify(entry, { 'b10:5': { ...record, id: 'b10:5' } })).toBe('b10:5');
  });

  it('keeps an id when a file is touched in place', () => {
    expect(identify({ path: '/b/x.epub', size: 10, mtime: 99 }, { old: record })).toBe('old');
  });

  it('gives a replaced file a new id', () => {
    expect(identify({ path: '/b/x.epub', size: 11, mtime: 99 }, { old: record })).toBe('b11:99');
  });
});
