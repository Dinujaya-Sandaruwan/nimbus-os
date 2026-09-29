import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { paragraph } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { countLines, countedPages, selectionCounts, wordCount } from './wordCount';

const note = (text: string) =>
  schema.nodes.footnote.create({ content: [paragraph(text, 'FootnoteText').toJSON()] });

const body = () =>
  schema.nodes.doc.create(null, [
    schema.nodes.paragraph.create(null, [schema.text('One two three'), note('A cited book')]),
    schema.nodes.text_box.create(null, paragraph('Boxed words here')),
    paragraph('Four five'),
  ]);

describe('wordCount', () => {
  it('leaves text boxes and notes out by default', () => {
    const doc = body();
    expect(wordCount(doc, 0, doc.content.size, false)).toEqual({
      words: 5,
      characters: 19,
      charactersWithSpaces: 22,
      paragraphs: 2,
    });
  });

  it('counts text boxes and notes when asked', () => {
    const doc = body();
    expect(wordCount(doc, 0, doc.content.size, true)).toEqual({
      words: 11,
      characters: 43,
      charactersWithSpaces: 50,
      paragraphs: 4,
    });
  });

  it('counts only the selected part of a text box', () => {
    const doc = body();
    const box = doc.child(0).nodeSize;
    // "Boxed" and the start of "words", inside the box's paragraph.
    const from = box + 2;
    expect(wordCount(doc, from, from + 8, true).words).toBe(2);
    expect(wordCount(doc, from, from + 8, false).words).toBe(0);
  });
});

describe('selectionCounts', () => {
  it('counts the whole document with nothing selected', () => {
    const state = EditorState.create({ doc: body() });
    expect(selectionCounts(state, false).words).toBe(5);
  });

  it('counts the selection', () => {
    const doc = body();
    const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1, 8) });
    expect(selectionCounts(state, false).words).toBe(2);
    expect(countedPages(state)).toBe(1);
  });
});

describe('countLines', () => {
  it('puts boxes sharing most of their height on one line', () => {
    expect(
      countLines([
        { top: 0, bottom: 20 },
        { top: 2, bottom: 18 },
        { top: 20, bottom: 40 },
        { top: 19, bottom: 41 },
        { top: 40, bottom: 60 },
      ]),
    ).toBe(3);
  });

  it('skips empty boxes', () => {
    expect(countLines([{ top: 5, bottom: 5 }])).toBe(0);
  });
});
