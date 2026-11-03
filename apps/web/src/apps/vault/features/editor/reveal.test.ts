import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';

import { caretPastMarkers, isEmbedRevealed, revealField, textStart } from './reveal';
import { noteLanguage } from './syntax';

function stateOf(doc: string, caret = 0) {
  const state = EditorState.create({
    doc,
    selection: { anchor: caret },
    extensions: [noteLanguage, revealField, caretPastMarkers],
  });
  ensureSyntaxTree(state, doc.length, 5000);
  return state;
}

const moved = (state: EditorState, anchor: number, userEvent = 'select') =>
  state.update({ selection: { anchor }, userEvent }).state.selection.main.head;

describe('textStart', () => {
  it.each([
    ['# Title', 2],
    ['### Title', 4],
    ['- item', 2],
    ['  - item', 4],
    ['- [ ] task', 6],
    ['1. item', 3],
    ['> quote', 2],
    ['> - quoted item', 4],
  ])('finds the text of %s', (line, at) => {
    expect(textStart(stateOf(line), 0)).toBe(at);
  });

  it.each(['plain text', '#nospace', '```\n# not a heading\n```'])(
    'finds no marker in %j',
    (doc) => {
      const state = stateOf(doc);
      expect(textStart(state, doc.indexOf('\n') + 1)).toBe(null);
    },
  );
});

describe('a caret arriving at the start of a marked line', () => {
  const doc = 'above\n## Title\nbelow';
  const line = doc.indexOf('##');

  it('goes to the start of the text, from another line', () => {
    expect(moved(stateOf(doc), line)).toBe(line + 3);
    expect(moved(stateOf(doc, doc.indexOf('below')), line + 1)).toBe(line + 3);
  });

  it('goes there from a click in the margin too', () => {
    expect(moved(stateOf(doc), line, 'select.pointer')).toBe(line + 3);
  });

  it('can still walk into the marker from the text', () => {
    expect(moved(stateOf(doc, line + 3), line + 2)).toBe(line + 2);
    expect(moved(stateOf(doc, line + 2), line + 1)).toBe(line + 1);
    expect(moved(stateOf(doc, line + 1), line)).toBe(line);
  });

  it('leaves code that looks like a marker alone', () => {
    const code = 'above\n```\n# comment\n```';
    expect(moved(stateOf(code), code.indexOf('# comment'))).toBe(code.indexOf('# comment'));
  });

  it('leaves a caret set by the app alone', () => {
    const state = stateOf(doc).update({ selection: { anchor: line } }).state;
    expect(state.selection.main.head).toBe(line);
  });
});

describe('isEmbedRevealed', () => {
  const doc = 'text ![[a.png]] text';
  const from = doc.indexOf('!');
  const to = doc.indexOf(']]') + 2;

  it('opens on a click, unlike the markup in text', () => {
    const state = stateOf(doc).update({
      selection: { anchor: from + 2 },
      userEvent: 'select.pointer',
    }).state;
    expect(isEmbedRevealed(state, from, to)).toBe(true);
  });

  it('stays shut for a match elsewhere, and for a caret elsewhere', () => {
    const elsewhere = stateOf(doc).update({ selection: { anchor: 1 } }).state;
    expect(isEmbedRevealed(elsewhere, from, to)).toBe(false);
    const found = stateOf(doc).update({
      selection: { anchor: 0, head: 4 },
      userEvent: 'select.search',
    }).state;
    expect(isEmbedRevealed(found, from, to)).toBe(false);
  });
});
