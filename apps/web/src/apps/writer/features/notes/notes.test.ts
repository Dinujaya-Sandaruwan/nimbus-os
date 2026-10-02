import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command, type Transaction } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, paragraph } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import {
  goToNote,
  insertNote,
  nearestNote,
  noteContent,
  noteSource,
  noteStoryName,
  notesIn,
  parseNoteStoryName,
} from './notes';

const note = (kind: 'foot' | 'end', text = '', custom: string | null = null) =>
  schema.nodes.footnote.create({
    kind,
    custom,
    content: text ? [paragraph(text, 'FootnoteText').toJSON()] : [],
  });

function stateOf(blocks: PMNode[], cursor = 1) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, blocks);
  const state = EditorState.create({ doc });
  return state.apply(state.tr.setSelection(TextSelection.create(doc, cursor)));
}

function run(state: EditorState, command: Command) {
  let next = state;
  let last: Transaction | null = null;
  const done = command(state, (tr) => {
    last = tr;
    next = state.apply(tr);
  });
  return { done, state: next, tr: last as Transaction | null };
}

/** "Alpha¹ beta² gammaⁱ": two footnotes and an endnote. */
const document = (cursor = 1) =>
  stateOf(
    [
      schema.nodes.paragraph.create({ style: 'Normal' }, [
        schema.text('Alpha'),
        note('foot', 'First'),
        schema.text(' beta'),
        note('foot', 'Second'),
        schema.text(' gamma'),
        note('end', 'Last'),
      ]),
    ],
    cursor,
  );

describe('notesIn', () => {
  it('numbers footnotes and endnotes apart, as Word does', () => {
    const notes = notesIn(document().doc);
    expect(notes.map(({ kind, mark }) => [kind, mark])).toEqual([
      ['foot', '1'],
      ['foot', '2'],
      ['end', 'i'],
    ]);
    // "Alpha" runs 1–6, so the first reference sits at 6.
    expect(notes[0]?.pos).toBe(6);
  });

  it('gives a note with a custom mark no number', () => {
    const state = stateOf([
      schema.nodes.paragraph.create({ style: 'Normal' }, [
        note('foot', 'a', '*'),
        note('foot', 'b'),
      ]),
    ]);
    expect(notesIn(state.doc).map((each) => each.mark)).toEqual(['*', '1']);
  });
});

describe('note story names', () => {
  it('name a note by its reference', () => {
    expect(parseNoteStoryName(noteStoryName(42))).toBe(42);
    expect(parseNoteStoryName('headers:1')).toBeNull();
    expect(parseNoteStoryName(null)).toBeNull();
  });
});

describe('noteContent', () => {
  it('starts an empty note with a paragraph in its text style', () => {
    const content = noteContent(note('end'));
    expect(content.childCount).toBe(1);
    expect(content.firstChild?.attrs.style).toBe('EndnoteText');
  });
});

describe('insertNote', () => {
  it('puts a reference after the selection and opens its note', () => {
    const start = stateOf([paragraph('Hello')], 6);
    const { done, state, tr } = run(start, insertNote('foot'));
    expect(done).toBe(true);
    const [inserted] = notesIn(state.doc);
    expect(inserted?.pos).toBe(6);
    expect(noteContent(inserted!.node).firstChild?.attrs.style).toBe('FootnoteText');
    expect(state.selection.head).toBe(7);
    expect(tr?.getMeta('writer-story')).toBe(noteStoryName(6));
  });
});

describe('noteSource', () => {
  it('reads a note out of its reference and writes it back', () => {
    const state = document();
    const source = noteSource(6);
    const story = source.doc(state.doc);
    expect(story.textContent).toBe('First');
    const edited = story.type.create(story.attrs, paragraph('Changed', 'FootnoteText'));
    const tr = source.put(state.tr, source.merge(source.kept(state.doc), edited));
    const [first, second] = notesIn(tr.doc);
    expect(noteContent(first!.node).firstChild?.textContent).toBe('Changed');
    expect(noteContent(second!.node).firstChild?.textContent).toBe('Second');
  });
});

describe('going from note to note', () => {
  it('goes to the next and the previous footnote', () => {
    const forward = run(document(), goToNote('foot')).state;
    expect(forward.selection.head).toBe(7);
    const again = run(forward, goToNote('foot')).state;
    expect(again.selection.head).toBe(13);
    expect(run(again, goToNote('foot', true)).state.selection.head).toBe(7);
  });

  it('goes to endnotes on their own', () => {
    expect(run(document(), goToNote('end')).state.selection.head).toBe(20);
  });

  it('finds the note nearest the cursor', () => {
    expect(nearestNote(document(15))?.pos).toBe(12);
  });
});
