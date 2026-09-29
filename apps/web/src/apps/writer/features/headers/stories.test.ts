import { EditorState } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs, paragraph } from '../../shared/model/document';

import {
  formatPageNumber,
  headerSource,
  kindOf,
  pageNumberOf,
  parseStoryName,
  storyDoc,
  storyLabel,
  storyName,
  withStory,
} from './stories';

const attrs = () => docAttrs(createDocument({ locale: 'en-US' }));

describe('kindOf', () => {
  it('gives the first page and even pages their own when the document says so', () => {
    const plain = { titlePage: false, evenAndOdd: false };
    expect([1, 2, 3].map((page) => kindOf(page, plain))).toEqual(['default', 'default', 'default']);
    const both = { titlePage: true, evenAndOdd: true };
    expect([1, 2, 3, 4].map((page) => kindOf(page, both))).toEqual([
      'first',
      'even',
      'default',
      'even',
    ]);
  });
});

describe('story names and labels', () => {
  it('round-trips a name and reads as Word writes it', () => {
    expect(parseStoryName(storyName('footers', 12))).toEqual({ part: 'footers', page: 12 });
    expect(parseStoryName('comments:1')).toBeNull();
    expect(parseStoryName(null)).toBeNull();
    expect(storyLabel('headers', 'first', false)).toBe('First Page Header');
    expect(storyLabel('footers', 'default', true)).toBe('Odd Page Footer');
    expect(storyLabel('footers', 'default', false)).toBe('Footer');
  });
});

describe('a story', () => {
  it('starts as one empty paragraph in the Header style', () => {
    const doc = storyDoc(attrs(), 'headers', 'default');
    expect(doc.childCount).toBe(1);
    expect(doc.firstChild?.attrs.style).toBe('Header');
    expect(docAttrs(doc).styles).toBe(attrs().styles);
  });

  it('is kept in the body as typed, and dropped when emptied', () => {
    const body = EditorState.create({ doc: createDocument({ locale: 'en-US' }) });
    const typed = storyDoc(attrs(), 'footers', 'even').type.create(null, [
      paragraph('Draft', 'Footer'),
    ]);
    const source = headerSource('footers', 'even');
    const kept = source.merge(source.kept(body.doc), typed);
    const next = body.apply(source.put(body.tr, kept));
    expect(storyDoc(docAttrs(next.doc), 'footers', 'even').textContent).toBe('Draft');
    expect(storyDoc(docAttrs(next.doc), 'footers', 'default').textContent).toBe('');
    const emptied = withStory(
      docAttrs(next.doc).footers,
      'even',
      storyDoc(attrs(), 'footers', 'even'),
    );
    expect(emptied).toEqual({});
  });
});

describe('page numbers', () => {
  it('counts in the chosen format from the chosen start', () => {
    expect(formatPageNumber(4, 'decimal')).toBe('4');
    expect(formatPageNumber(1994, 'upperRoman')).toBe('MCMXCIV');
    expect(formatPageNumber(9, 'lowerRoman')).toBe('ix');
    expect(formatPageNumber(28, 'lowerLetter')).toBe('bb');
    expect(formatPageNumber(3, 'upperLetter')).toBe('C');
    expect(pageNumberOf(2, { pageNumbers: { format: 'decimal', start: 10 } })).toBe('11');
    expect(pageNumberOf(3, { pageNumbers: { format: 'lowerRoman' } })).toBe('iii');
  });
});
