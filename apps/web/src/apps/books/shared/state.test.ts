import { beforeEach, describe, expect, it } from 'vitest';

import { notesFileName, notesToMarkdown } from './exportNotes';
import { useBooksStore } from './store';
import { resolveTheme } from './themes';
import type { Highlight } from './types';

const highlight = (over: Partial<Highlight>): Highlight => ({
  id: 'h',
  anchor: { kind: 'pdf', page: 1, rects: [] },
  color: 'yellow',
  text: 'Moss on stones',
  note: '',
  label: 'One',
  progress: 0.2,
  createdAt: 1,
  ...over,
});

describe('book state', () => {
  beforeEach(() => {
    useBooksStore.setState({ books: {} });
  });

  it('keeps a location and marks the book finished at the end', () => {
    const { setLocation } = useBooksStore.getState();
    setLocation('a', { kind: 'pdf', page: 3, y: 0 }, 0.4);
    expect(useBooksStore.getState().books.a?.finished).toBe(false);
    setLocation('a', { kind: 'pdf', page: 300, y: 0 }, 0.99);
    expect(useBooksStore.getState().books.a?.finished).toBe(true);
  });

  it('adds, edits and removes highlights', () => {
    const store = useBooksStore.getState();
    store.addHighlight('a', highlight({}));
    store.updateHighlight('a', 'h', { color: 'pink', note: 'Why?' });
    expect(useBooksStore.getState().books.a?.highlights[0]).toMatchObject({
      color: 'pink',
      note: 'Why?',
    });
    store.removeHighlight('a', 'h');
    expect(useBooksStore.getState().books.a?.highlights).toEqual([]);
  });
});

describe('notesToMarkdown', () => {
  it('orders highlights by position under chapter headings, with notes', () => {
    const text = notesToMarkdown({ title: 'Lantern', author: 'Ida' }, [
      highlight({ id: '2', label: 'Two', progress: 0.6, text: 'Second', note: 'Mine' }),
      highlight({ id: '1', label: 'One', progress: 0.1, text: 'First' }),
    ]);
    expect(text.indexOf('### One')).toBeLessThan(text.indexOf('### Two'));
    expect(text).toContain('> Second\n\nMine');
    expect(text.startsWith('# Lantern\n*Ida*')).toBe(true);
  });

  it('makes a safe file name', () => {
    expect(notesFileName('A/B: C?')).toBe('A B C - Notes.md');
  });
});

describe('resolveTheme', () => {
  it('follows the system only when asked to', () => {
    expect(resolveTheme('system', true).name).toBe('dark');
    expect(resolveTheme('system', false).name).toBe('light');
    expect(resolveTheme('sepia', true).name).toBe('sepia');
  });
});
