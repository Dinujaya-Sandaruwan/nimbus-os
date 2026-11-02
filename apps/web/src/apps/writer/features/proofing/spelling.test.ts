import { EditorState, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { addToDictionary, ignoreAll, resetPersonal } from './personal';
import { contextOf, nextMisspelling } from './review';
import type { Speller } from './speller';
import {
  caretAfterCheck,
  misspellingAt,
  replaceEveryWord,
  replaceWord,
  spellingKey,
  spellingPlugin,
} from './spelling';

const WRONG = new Set(['teh', 'recieve']);

const speller: Speller = {
  check: (words) => Promise.resolve(new Set(words.filter((word) => WRONG.has(word)))),
  suggest: (word) => Promise.resolve(word === 'teh' ? ['the', 'ten'] : ['receive']),
};

function docOf(...lines: string[]) {
  const doc = createDocument();
  return doc.type.create(
    doc.attrs,
    lines.map((line) => schema.nodes.paragraph.create(null, line ? schema.text(line) : null)),
  );
}

function viewOf(...lines: string[]) {
  const state = EditorState.create({
    doc: docOf(...lines),
    plugins: [spellingPlugin(() => speller)],
  });
  const view = new EditorView(document.createElement('div'), { state });
  return view;
}

const underlined = (view: EditorView) =>
  (spellingKey.getState(view.state)?.find() ?? []).map((found) =>
    view.state.doc.textBetween(found.from, found.to),
  );

const settle = async () => {
  await vi.advanceTimersByTimeAsync(1000);
};

describe('checking as you type', () => {
  beforeEach(() => {
    resetPersonal();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('underlines misspelled words and only them', async () => {
    const view = viewOf('I saw teh dog', 'and recieve it');
    await settle();
    expect(underlined(view)).toEqual(['teh', 'recieve']);
    view.destroy();
  });

  it('waits for the word being typed to be finished', async () => {
    const view = viewOf('teh');
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4)));
    await settle();
    expect(underlined(view)).toEqual([]);
    view.dispatch(view.state.tr.insertText(' '));
    await settle();
    expect(underlined(view)).toEqual(['teh']);
    view.destroy();
  });

  it('follows a word as the text before it changes, and drops it once fixed', async () => {
    const view = viewOf('teh dog');
    await settle();
    view.dispatch(view.state.tr.insertText('so ', 1));
    expect(underlined(view)).toEqual(['teh']);
    view.dispatch(view.state.tr.insertText('the', 4, 7));
    await settle();
    expect(underlined(view)).toEqual([]);
    view.destroy();
  });

  it('forgets words added to the dictionary or ignored', async () => {
    const view = viewOf('teh recieve');
    await settle();
    expect(underlined(view)).toHaveLength(2);
    addToDictionary('Teh');
    await settle();
    expect(underlined(view)).toEqual(['recieve']);
    ignoreAll('recieve');
    await settle();
    expect(underlined(view)).toEqual([]);
    view.destroy();
  });

  it('puts nothing on the undo stack and leaves the document as it was', async () => {
    const view = viewOf('teh');
    const before = view.state.doc;
    await settle();
    expect(view.state.doc).toBe(before);
    view.destroy();
  });

  it('finds the word the caret is on', async () => {
    const view = viewOf('a teh dog');
    await settle();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 5)));
    expect(misspellingAt(view.state)).toMatchObject({ word: 'teh', from: 3, to: 6 });
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 8)));
    expect(misspellingAt(view.state)).toBeNull();
    view.destroy();
  });

  it('corrects one word or every copy of it', () => {
    const view = viewOf('teh cat', 'teh dog');
    replaceWord({ from: 1, to: 4 }, 'the')(view.state, view.dispatch.bind(view));
    expect(view.state.doc.child(0).textContent).toBe('the cat');
    const all = viewOf('teh cat', 'teh dog');
    replaceEveryWord('teh', 'the')(all.state, all.dispatch.bind(all));
    expect(all.state.doc.textContent).toBe('the catthe dog');
    view.destroy();
    all.destroy();
  });
});

describe('going through the document', () => {
  beforeEach(resetPersonal);

  it('collapses the selection by the last word once the check is over', () => {
    const doc = docOf('teh start');
    let state = EditorState.create({
      doc,
      selection: TextSelection.create(doc, 1, 4),
    });
    caretAfterCheck(4)(state, (tr) => (state = state.apply(tr)));
    expect(state.selection.empty).toBe(true);
    expect(state.selection.from).toBe(4);
    caretAfterCheck(9999)(state, (tr) => (state = state.apply(tr)));
    expect(state.selection.empty).toBe(true);
  });

  it('goes on from where it is, then wraps to where it began', async () => {
    const doc = docOf('teh start', 'teh end');
    const second = (await nextMisspelling(doc, speller, 5, 5))!;
    expect(second.from).toBe(12);
    expect(await nextMisspelling(doc, speller, second.to, 5)).toMatchObject({ from: 1 });
  });

  it('is done once round', async () => {
    const doc = docOf('teh start', 'fine');
    expect(await nextMisspelling(doc, speller, 4, 1)).toBeNull();
  });

  it('skips what is accepted', async () => {
    const doc = docOf('teh recieve');
    ignoreAll('teh');
    expect(await nextMisspelling(doc, speller, 1, 1)).toMatchObject({ word: 'recieve' });
  });

  it('shows a word in its sentence', () => {
    const doc = docOf('I saw teh dog');
    expect(contextOf(doc, { from: 7, to: 10 })).toEqual({
      before: 'I saw ',
      word: 'teh',
      after: ' dog',
    });
  });
});
