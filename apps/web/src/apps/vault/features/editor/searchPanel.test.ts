import { openSearchPanel, SearchQuery, closeSearchPanel, getSearchQuery } from '@codemirror/search';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { countLabel, countMatches, findInNote } from './searchPanel';
import { stubEditorLayout } from './testing';

beforeAll(stubEditorLayout);

describe('countMatches', () => {
  const state = (doc: string, anchor = 0, head = anchor) =>
    EditorState.create({ doc, selection: { anchor, head } });
  const query = (search: string) => new SearchQuery({ search, literal: true });

  it('counts, and knows which one is selected', () => {
    const doc = 'a x a x a';
    expect(countMatches(state(doc), query('a'))).toEqual({
      total: 3,
      capped: false,
      current: null,
    });
    expect(countMatches(state(doc, 4, 5), query('a')).current).toBe(2);
  });

  it('gives up counting at the cap', () => {
    const result = countMatches(state('a '.repeat(1500)), query('a'));
    expect(result).toMatchObject({ total: 999, capped: true });
    expect(countLabel(query('a'), result)).toBe('999+');
  });

  it('says what it found', () => {
    expect(countLabel(query(''), { total: 0, capped: false, current: null })).toBe('');
    expect(countLabel(query('z'), { total: 0, capped: false, current: null })).toBe('No matches');
    expect(countLabel(query('a'), { total: 3, capped: false, current: 2 })).toBe('2 of 3');
    expect(countLabel(query('a'), { total: 3, capped: false, current: null })).toBe('3');
  });
});

describe('the find panel', () => {
  let view: EditorView;

  function open(doc: string, caret = 0) {
    view = new EditorView({
      state: EditorState.create({ doc, selection: { anchor: caret }, extensions: findInNote }),
      parent: document.body,
    });
    openSearchPanel(view);
    const input = view.dom.querySelector<HTMLInputElement>('input.cm-vFindInput');
    if (!input) throw new Error('No field');
    return input;
  }
  const type = (input: HTMLInputElement, text: string) => {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const button = (name: string) =>
    view.dom.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
  const count = () => view.dom.querySelector('.cm-vFindCount')?.textContent;
  const selected = () => {
    const { from, to } = view.state.selection.main;
    return [from, to];
  };

  afterEach(() => view.destroy());

  it('takes the typing straight away', () => {
    const input = open('words');
    expect(document.activeElement).toBe(input);
  });

  it('brings the first match after the caret into view while typing', () => {
    const input = open('one two one two', 5);
    type(input, 'one');
    expect(selected()).toEqual([8, 11]);
    expect(count()).toBe('2 of 2');
  });

  it('looks from the same place as the word grows', () => {
    const input = open('tw two', 0);
    type(input, 't');
    type(input, 'tw');
    type(input, 'two');
    expect(selected()).toEqual([3, 6]);
  });

  it('wraps to the top when nothing lies ahead', () => {
    const input = open('one two', 5);
    type(input, 'one');
    expect(selected()).toEqual([0, 3]);
  });

  it('steps through matches with Enter and the buttons', () => {
    const input = open('a a a');
    type(input, 'a');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(selected()).toEqual([2, 3]);
    button('Next match')?.click();
    expect(selected()).toEqual([4, 5]);
    button('Previous match')?.click();
    expect(selected()).toEqual([2, 3]);
  });

  it('matches case only when asked', () => {
    const input = open('Word word');
    type(input, 'word');
    expect(count()).toBe('1 of 2');
    button('Match case')?.click();
    expect(button('Match case')?.getAttribute('aria-pressed')).toBe('true');
    expect(getSearchQuery(view.state).caseSensitive).toBe(true);
    expect(count()).toBe('1 of 1');
    expect(selected()).toEqual([5, 9]);
  });

  it("says so when nothing matches, and doesn't move", () => {
    const input = open('words', 2);
    type(input, 'zz');
    expect(count()).toBe('No matches');
    expect(selected()).toEqual([2, 2]);
  });

  it('closes', () => {
    open('words');
    closeSearchPanel(view);
    expect(view.dom.querySelector('.cm-vFind')).toBeNull();
  });
});
