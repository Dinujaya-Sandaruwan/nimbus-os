import { EditorState, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { afterEach, describe, expect, it } from 'vitest';

import { applyList } from '../../shared/editor/lists';
import { createDocument, docAttrs } from '../../shared/model/document';
import { bulletLevels, listLevel } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';
import type { NumRef } from '../../shared/model/types';

import { listAutoFormat, markerNumber, typedLevels } from './autoFormat';

let view: EditorView | null = null;
afterEach(() => view?.destroy());

/** A view of paragraphs `texts` with the cursor at the end of the last. */
function viewOf(...texts: string[]): EditorView {
  const blank = createDocument({ locale: 'en-US' });
  const paragraphs = texts.map((text) =>
    schema.nodes.paragraph.create({ style: 'Normal' }, text ? schema.text(text) : undefined),
  );
  const doc = blank.type.create(blank.attrs, paragraphs);
  const state = EditorState.create({
    doc,
    selection: TextSelection.atEnd(doc),
    plugins: listAutoFormat(),
  });
  view = new EditorView(document.createElement('div'), { state });
  return view;
}

/** Types `text` at the cursor as the keyboard would, input rules and all. */
function type(target: EditorView, text: string) {
  for (const char of text) {
    const { from, to } = target.state.selection;
    const handled = target.someProp('handleTextInput', (handle) =>
      handle(target, from, to, char, () => target.state.tr.insertText(char, from, to)),
    );
    if (!handled) target.dispatch(target.state.tr.insertText(char, from, to));
  }
}

const last = (target: EditorView) => target.state.doc.lastChild!;
const levelOf = (target: EditorView) =>
  listLevel(docAttrs(target.state.doc).numbering, last(target).attrs.num as NumRef);

describe('list AutoFormat', () => {
  it('reads the markers Word numbers from', () => {
    expect(markerNumber('3')).toEqual({ format: 'decimal', start: 3 });
    expect(markerNumber('c')).toEqual({ format: 'lowerLetter', start: 3 });
    expect(markerNumber('B')).toEqual({ format: 'upperLetter', start: 2 });
    expect(markerNumber('i')).toEqual({ format: 'lowerRoman', start: 1 });
    expect(markerNumber('IV')).toEqual({ format: 'upperRoman', start: 4 });
    expect(markerNumber('0')).toBeNull();
    expect(markerNumber('ab')).toBeNull();
    expect(markerNumber('Iv')).toBeNull();
  });

  it('knows the typed starts of lists', () => {
    expect(typedLevels('*')?.[0]).toMatchObject({ format: 'bullet', text: '•' });
    expect(typedLevels('-')?.[0]).toMatchObject({ format: 'bullet', text: '–' });
    expect(typedLevels('a)')?.[0]).toMatchObject({ format: 'lowerLetter', text: '%1)' });
    expect(typedLevels('4.')?.[0]).toMatchObject({ format: 'decimal', text: '%1.', start: 4 });
    expect(typedLevels('hello.')).toBeNull();
    expect(typedLevels('1')).toBeNull();
  });

  it('turns "* " at the start of a paragraph into a bullet', () => {
    const target = viewOf('');
    type(target, '* Milk');
    expect(last(target).textContent).toBe('Milk');
    expect(last(target).attrs.style).toBe('ListParagraph');
    expect(levelOf(target)).toMatchObject({ format: 'bullet', text: '•' });
  });

  it('numbers from "1. " and "a) "', () => {
    const numbered = viewOf('');
    type(numbered, '1. First');
    expect(last(numbered).textContent).toBe('First');
    expect(levelOf(numbered)).toMatchObject({ format: 'decimal', text: '%1.' });
    view?.destroy();
    const lettered = viewOf('');
    type(lettered, 'a) First');
    expect(levelOf(lettered)).toMatchObject({ format: 'lowerLetter', text: '%1)' });
  });

  it('leaves text alone past the start, and items already in a list', () => {
    const typed = viewOf('Buy');
    type(typed, ' * eggs');
    expect(last(typed).textContent).toBe('Buy * eggs');
    expect(last(typed).attrs.num).toBeNull();
    view?.destroy();

    const listed = viewOf('');
    applyList(bulletLevels())(listed.state, (tr) => listed.dispatch(tr));
    type(listed, '1. x');
    expect(last(listed).textContent).toBe('1. x');
  });

  it('gives the typed text back on Backspace straight after', () => {
    const target = viewOf('');
    type(target, '1. ');
    expect(last(target).attrs.num).not.toBeNull();
    const handled = target.someProp('handleKeyDown', (handle) =>
      handle(target, new KeyboardEvent('keydown', { key: 'Backspace' })),
    );
    expect(handled).toBe(true);
    expect(last(target).textContent).toBe('1. ');
    expect(last(target).attrs.num).toBeNull();
  });
});
