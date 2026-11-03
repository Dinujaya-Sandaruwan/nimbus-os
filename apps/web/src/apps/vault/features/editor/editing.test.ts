import { describe, expect, it } from 'vitest';

import {
  completeLink,
  continueList,
  indentLines,
  linkHeadingQueryAt,
  linkQueryAt,
  tagQueryAt,
  wrapSelection,
  type Edit,
} from './editing';

const apply = (text: string, edit: Edit | null) =>
  edit ? text.slice(0, edit.from) + edit.text + text.slice(edit.to) : text;

const caretAt = (at: number) => ({ start: at, end: at });

function enter(text: string) {
  const edit = continueList(text, caretAt(text.length));
  return { text: apply(text, edit), edit };
}

describe('continueList', () => {
  it('carries bullets, numbers, boxes and quotes on to the next line', () => {
    expect(enter('- item').text).toBe('- item\n- ');
    expect(enter('  * item').text).toBe('  * item\n  * ');
    expect(enter('1. one').text).toBe('1. one\n2. ');
    expect(enter('9) nine').text).toBe('9) nine\n10) ');
    expect(enter('- [x] done').text).toBe('- [x] done\n- [ ] ');
    expect(enter('> said').text).toBe('> said\n> ');
    expect(enter('> - in quote').text).toBe('> - in quote\n> - ');
  });

  it('ends the list when the item is empty', () => {
    expect(enter('- one\n- ').text).toBe('- one\n\n');
    expect(enter('para\n\n- ').text).toBe('para\n\n');
    expect(enter('- [ ] ').text).toBe('');
    expect(enter('> ').text).toBe('');
  });

  it('leaves plain text, and a selection, to the browser', () => {
    expect(enter('plain').edit).toBeNull();
    expect(continueList('- item', { start: 2, end: 4 })).toBeNull();
  });

  it('splits an item when the caret is inside it', () => {
    const text = '- onetwo';
    expect(apply(text, continueList(text, caretAt(5)))).toBe('- one\n- two');
  });
});

describe('indentLines', () => {
  it('adds a tab at the caret in plain text', () => {
    expect(apply('ab', indentLines('ab', caretAt(1), false))).toBe('a\tb');
  });

  it('indents a whole list item from anywhere in it', () => {
    expect(apply('- item', indentLines('- item', caretAt(4), false))).toBe('\t- item');
  });

  it('moves every line of a selection, in both directions', () => {
    const text = 'one\ntwo\nthree';
    const edit = indentLines(text, { start: 1, end: 5 }, false);
    expect(apply(text, edit)).toBe('\tone\n\ttwo\nthree');
    expect(edit?.select).toEqual({ start: 2, end: 7 });
    const out = '\tone\n    two\n  three';
    expect(apply(out, indentLines(out, { start: 0, end: out.length }, true))).toBe(
      'one\ntwo\nthree',
    );
  });

  it('does nothing to take out when nothing is indented', () => {
    expect(indentLines('one', caretAt(1), true)).toBeNull();
  });

  it('leaves alone a line the selection only reaches the start of', () => {
    const text = 'one\ntwo';
    expect(apply(text, indentLines(text, { start: 0, end: 4 }, false))).toBe('\tone\ntwo');
  });
});

describe('wrapSelection', () => {
  it('wraps, and unwraps from inside or outside the markers', () => {
    expect(apply('a word b', wrapSelection('a word b', { start: 2, end: 6 }, '**'))).toBe(
      'a **word** b',
    );
    expect(apply('a **word** b', wrapSelection('a **word** b', { start: 4, end: 8 }, '**'))).toBe(
      'a word b',
    );
    expect(apply('a **word** b', wrapSelection('a **word** b', { start: 2, end: 10 }, '**'))).toBe(
      'a word b',
    );
  });

  it('puts the caret between markers when nothing is selected', () => {
    const edit = wrapSelection('ab', caretAt(1), '*');
    expect(apply('ab', edit)).toBe('a**b');
    expect(edit.select).toEqual(caretAt(2));
  });

  const toggle = (marked: string, marker: '*' | '**') => {
    // The selected text is between the bars.
    const start = marked.indexOf('|');
    const end = marked.lastIndexOf('|') - 1;
    const text = marked.replaceAll('|', '');
    const edit = wrapSelection(text, { start, end }, marker);
    const after = apply(text, edit);
    return `${after.slice(0, edit.select.start)}|${after.slice(edit.select.start, edit.select.end)}|${after.slice(edit.select.end)}`;
  };

  it('adds italic to bold and bold to italic, whether or not the stars are selected', () => {
    expect(toggle('a |**me**| b', '*')).toBe('a ***|me|*** b');
    expect(toggle('a **|me|** b', '*')).toBe('a ***|me|*** b');
    expect(toggle('a |*me*| b', '**')).toBe('a ***|me|*** b');
    expect(toggle('a *|me|* b', '**')).toBe('a ***|me|*** b');
  });

  it('takes one off both and leaves the other', () => {
    expect(toggle('a ***|me|*** b', '*')).toBe('a **|me|** b');
    expect(toggle('a |***me***| b', '*')).toBe('a **|me|** b');
    expect(toggle('a ***|me|*** b', '**')).toBe('a *|me|* b');
    expect(toggle('a |***me***| b', '**')).toBe('a *|me|* b');
  });

  it('takes a lone mark off', () => {
    expect(toggle('a *|me|* b', '*')).toBe('a |me| b');
    expect(toggle('a |*me*| b', '*')).toBe('a |me| b');
    expect(toggle('a **|me|** b', '**')).toBe('a |me| b');
  });

  it('comes back to where it started', () => {
    const once = toggle('a **|me|** b', '*');
    expect(toggle(once, '*')).toBe('a **|me|** b');
    const both = toggle(toggle('a |me| b', '*'), '**');
    expect(both).toBe('a ***|me|*** b');
    expect(toggle(toggle(both, '*'), '**')).toBe('a |me| b');
  });

  it('goes by stars on both sides, not on one', () => {
    expect(toggle('2 *|3| 4', '*')).toBe('2 **|3|* 4');
    expect(toggle('**a** |b| **c**', '*')).toBe('**a** *|b|* **c**');
  });

  it('empties marks around nothing, and adds to them', () => {
    expect(toggle('a||b', '**')).toBe('a**||**b');
    expect(toggle('a**||**b', '**')).toBe('a||b');
    expect(toggle('a**||**b', '*')).toBe('a***||***b');
    expect(toggle('a|****|b', '**')).toBe('a||b');
  });
});

describe('tags being typed', () => {
  it('notices a # where a tag can start', () => {
    expect(tagQueryAt('see #ta', 7)).toEqual({ from: 4, query: 'ta' });
    expect(tagQueryAt('#ta', 3)).toEqual({ from: 0, query: 'ta' });
    expect(tagQueryAt('see (#', 6)).toEqual({ from: 5, query: '' });
    expect(tagQueryAt('see #area/su', 12)).toEqual({ from: 4, query: 'area/su' });
  });

  it('leaves alone a heading, a link and text with a # in it', () => {
    expect(tagQueryAt('#', 1)).toBeNull();
    expect(tagQueryAt('## ta', 5)).toBeNull();
    expect(tagQueryAt('##ta', 4)).toBeNull();
    expect(tagQueryAt('a#ta', 4)).toBeNull();
    expect(tagQueryAt('[[Plan#ta', 9)).toBeNull();
    expect(tagQueryAt('#done now', 9)).toBeNull();
  });
});

describe('links being typed', () => {
  it('notices a [[ before the caret on the same line', () => {
    expect(linkQueryAt('see [[Pl', 8)).toEqual({ from: 6, query: 'Pl' });
    expect(linkQueryAt('see [[', 6)).toEqual({ from: 6, query: '' });
    expect(linkQueryAt('see [[Plan]] then', 17)).toBeNull();
    expect(linkQueryAt('[[Plan|al', 9)).toBeNull();
    expect(linkQueryAt('[[Plan\nnext', 11)).toBeNull();
    expect(linkQueryAt('nothing', 3)).toBeNull();
  });

  it('notices a heading being typed after the #', () => {
    expect(linkHeadingQueryAt('see [[Plan#he', 13)).toEqual({
      from: 11,
      target: 'Plan',
      query: 'he',
    });
    expect(linkHeadingQueryAt('[[#', 3)).toEqual({ from: 3, target: '', query: '' });
    expect(linkHeadingQueryAt('[[Plan', 6)).toBeNull();
    expect(linkHeadingQueryAt('[[Plan#a|b', 10)).toBeNull();
    expect(linkHeadingQueryAt('[[Plan#^id', 10)).toBeNull();
    expect(linkHeadingQueryAt('[[Plan#a]] #b', 13)).toBeNull();
  });

  it('finishes the link, and uses closing brackets already there', () => {
    const open = 'see [[Pl';
    const edit = completeLink(open, { from: 6, query: 'Pl' }, 8, 'Plan');
    expect(apply(open, edit)).toBe('see [[Plan]]');
    expect(edit.select).toEqual(caretAt(12));
    const closed = 'see [[Pl]] x';
    expect(apply(closed, completeLink(closed, { from: 6, query: 'Pl' }, 8, 'Plan'))).toBe(
      'see [[Plan]] x',
    );
  });
});
