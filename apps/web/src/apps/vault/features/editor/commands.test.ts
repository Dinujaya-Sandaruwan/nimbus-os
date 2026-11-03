import { ensureSyntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state';
import { describe, expect, it } from 'vitest';

import { addLink, enterInList, indentLess, indentMore, toggleBold, toggleItalic } from './commands';
import { noteLanguage } from './syntax';

/** Runs a command on text where | marks the caret, or two of them a selection. */
function run(command: StateCommand, marked: string) {
  const first = marked.indexOf('|');
  const second = marked.indexOf('|', first + 1);
  const doc = marked.replaceAll('|', '');
  let state = EditorState.create({
    doc,
    selection: EditorSelection.single(first, second === -1 ? first : second - 1),
    extensions: noteLanguage,
  });
  ensureSyntaxTree(state, doc.length, 5000);
  const handled = command({
    state,
    dispatch: (tr) => {
      state = tr.state;
    },
  });
  const { from, to, empty } = state.selection.main;
  const text = state.doc.toString();
  const shown = empty
    ? `${text.slice(0, from)}|${text.slice(from)}`
    : `${text.slice(0, from)}|${text.slice(from, to)}|${text.slice(to)}`;
  return { handled, shown };
}

describe('Enter', () => {
  it('continues a bullet', () => {
    expect(run(enterInList, '- one|').shown).toBe('- one\n- |');
  });
  it('counts an ordered list on', () => {
    expect(run(enterInList, '1. one|').shown).toBe('1. one\n2. |');
  });
  it('starts a new open task', () => {
    expect(run(enterInList, '- [x] one|').shown).toBe('- [x] one\n- [ ] |');
  });
  it('ends the list from an empty item', () => {
    expect(run(enterInList, '- one\n- |').shown).toBe('- one\n|');
  });
  it('continues a quote', () => {
    expect(run(enterInList, '> one|').shown).toBe('> one\n> |');
  });
  it('leaves plain lines to the default', () => {
    expect(run(enterInList, 'one|').handled).toBe(false);
  });
  it('leaves code to the default', () => {
    expect(run(enterInList, '```\n- one|\n```').handled).toBe(false);
    expect(run(enterInList, '    - one|').handled).toBe(false);
  });
});

describe('Tab', () => {
  it('indents a list line and keeps the caret with its text', () => {
    expect(run(indentMore, '- one|').shown).toBe('\t- one|');
  });
  it('outdents', () => {
    expect(run(indentLess, '\t- one|').shown).toBe('- one|');
  });
  it('keeps the key even with nothing to outdent', () => {
    expect(run(indentLess, 'one|').handled).toBe(true);
  });
});

describe('Cmd+B and Cmd+I', () => {
  it('wraps a selection', () => {
    expect(run(toggleBold, 'a |word| b').shown).toBe('a **|word|** b');
    expect(run(toggleItalic, 'a |word| b').shown).toBe('a *|word|* b');
  });
  it('takes the wrapping back off', () => {
    expect(run(toggleBold, 'a **|word|** b').shown).toBe('a |word| b');
  });
  it('puts the caret between markers with nothing selected', () => {
    expect(run(toggleBold, 'a |').shown).toBe('a **|**');
  });
});

describe('Cmd+K', () => {
  it('turns selected words into link text, caret at the address', () => {
    expect(run(addLink, 'a |word| b').shown).toBe('a [word](|) b');
  });
  it('turns a selected address into the link, caret at the text', () => {
    expect(run(addLink, '|https://a.example|').shown).toBe('[|](https://a.example)');
  });
  it('starts an empty link at its text', () => {
    expect(run(addLink, 'a |').shown).toBe('a [|]()');
  });
});
