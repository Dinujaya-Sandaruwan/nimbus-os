import { ensureSyntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state';
import { describe, expect, it } from 'vitest';

import {
  addLink,
  codeBlockAt,
  enterInList,
  indentLess,
  indentMore,
  toggleBold,
  toggleItalic,
  toggleTaskLines,
} from './commands';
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
    expect(run(enterInList, '- one\n- |').shown).toBe('- one\n\n|');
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

describe('codeBlockAt', () => {
  const at = (doc: string, pos: number) => {
    const state = EditorState.create({ doc, extensions: noteLanguage });
    ensureSyntaxTree(state, doc.length, 5000);
    return codeBlockAt(state, pos);
  };

  it('finds the fenced block around a place, and knows it closes', () => {
    const doc = 'a\n```js\nconst b = 1;\n\nc\n```\nd';
    const block = { from: 2, to: 27, closed: true };
    expect(at(doc, 10)).toEqual(block);
    expect(at(doc, 22)).toEqual(block);
    expect(at(doc, 27)).toEqual(block);
    expect(at(doc, 1)).toBeNull();
    expect(at(doc, 28)).toBeNull();
  });

  it('knows when a fence never closes', () => {
    const doc = 'a\n```\nb\n\nc';
    expect(at(doc, 7)).toEqual({ from: 2, to: doc.length, closed: false });
    expect(at(doc, doc.length)).toEqual({ from: 2, to: doc.length, closed: false });
    expect(at('```', 3)).toEqual({ from: 0, to: 3, closed: false });
  });

  it('finds an indented block and one in a list', () => {
    expect(at('a\n\n    code\n\nb', 8)).toEqual({ from: 7, to: 11, closed: true });
    const listed = '- a\n\n  ```\n  b\n  ```\n';
    expect(at(listed, 13)).toMatchObject({ closed: true });
  });

  it('isn’t fooled by inline code', () => {
    expect(at('a `b` c', 3)).toBeNull();
  });
});

describe('toggleTaskLines', () => {
  it('moves one line on a step at a time', () => {
    expect(run(toggleTaskLines, 'buy mi|lk').shown.replaceAll('|', '')).toBe('- [ ] buy milk');
    expect(run(toggleTaskLines, '- buy mi|lk').shown.replaceAll('|', '')).toBe('- [ ] buy milk');
    expect(run(toggleTaskLines, '- [ ] buy mi|lk').shown.replaceAll('|', '')).toBe(
      '- [x] buy milk',
    );
    expect(run(toggleTaskLines, '- [x] buy mi|lk').shown.replaceAll('|', '')).toBe(
      '- [ ] buy milk',
    );
    expect(run(toggleTaskLines, '- [/] buy mi|lk').shown.replaceAll('|', '')).toBe(
      '- [ ] buy milk',
    );
  });

  it('keeps a list’s number and indent, and a quote’s mark', () => {
    expect(run(toggleTaskLines, '  1. o|ne').shown.replaceAll('|', '')).toBe('  1. [ ] one');
    expect(run(toggleTaskLines, '> o|ne').shown.replaceAll('|', '')).toBe('> - [ ] one');
  });

  it('does every line the selection touches', () => {
    expect(run(toggleTaskLines, 'o|ne\nt|wo\nthree').shown.replaceAll('|', '')).toBe(
      '- [ ] one\n- [ ] two\nthree',
    );
  });
});
