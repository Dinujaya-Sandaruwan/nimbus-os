import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { findInPane, selectedQuery } from './commands';
import { currentMatch, searchOf, searchPlugin, setSearch } from './highlight';
import { resultContext } from './results';
import { FIND_DEFAULTS, findAll } from './search';

function stateOf(texts: string[], from = 1, to = from) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(
    blank.attrs,
    texts.map((text) => schema.nodes.paragraph.create({ style: 'Normal' }, schema.text(text))),
  );
  return EditorState.create({
    doc,
    selection: TextSelection.create(doc, from, to),
    plugins: [searchPlugin()],
  });
}

describe('resultContext', () => {
  it('shows a short paragraph whole around what was found', () => {
    const state = stateOf(['The quick fox.']);
    const [match] = findAll(state.doc, 'quick', FIND_DEFAULTS);
    if (!match) throw new Error('found');
    expect(resultContext(state.doc, match)).toEqual({
      before: 'The ',
      text: 'quick',
      after: ' fox.',
    });
  });

  it('cuts a long paragraph at the words around it', () => {
    const words = Array.from({ length: 30 }, (_, i) => `word${i}`).join(' ');
    const state = stateOf([words]);
    const [match] = findAll(state.doc, 'word15', FIND_DEFAULTS);
    if (!match) throw new Error('found');
    const { before, after } = resultContext(state.doc, match);
    expect(before.startsWith('…word')).toBe(true);
    expect(before.endsWith('word14 ')).toBe(true);
    expect(after.endsWith('…')).toBe(true);
    expect(after).not.toMatch(/\s…$/);
  });
});

describe('the search', () => {
  it('finds again after each edit and knows which result is selected', () => {
    let state = stateOf(['a cat, a cat']);
    setSearch({ query: 'cat', highlight: true })(state, (tr) => (state = state.apply(tr)));
    expect(searchOf(state).matches).toHaveLength(2);
    state = state.apply(state.tr.insertText('cat ', 1));
    expect(searchOf(state).matches).toHaveLength(3);
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 7, 10)));
    expect(currentMatch(state)).toBe(1);
  });

  it('starts Ctrl+F from selected text in one paragraph', () => {
    expect(selectedQuery(stateOf(['one two'], 5, 8))).toBe('two');
    expect(selectedQuery(stateOf(['one', 'two'], 2, 7))).toBeNull();
    expect(selectedQuery(stateOf(['one'], 2))).toBeNull();
    let state = stateOf(['one two one'], 1, 4);
    findInPane(state, (tr) => (state = state.apply(tr)));
    expect(searchOf(state).matches).toHaveLength(2);
  });
});
