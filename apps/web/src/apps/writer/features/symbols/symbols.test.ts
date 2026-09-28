import type { Command } from 'prosemirror-state';
import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import {
  DEFAULT_RECENT,
  hexCode,
  insertSymbol,
  parseCode,
  RECENT_COUNT,
  subsetOf,
  SYMBOLS,
  toggleCharacterCode,
  withRecent,
} from './symbols';

/** One paragraph of `text`, bold, the selection from `from` to `to`. */
function stateAt(text: string, from: number, to = from) {
  const blank = createDocument({ locale: 'en-US' });
  const bold = schema.marks.bold.create();
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style: 'Normal' }, schema.text(text, [bold])),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

describe('the symbol grid', () => {
  it('leaves out code points with nothing to draw', () => {
    expect(SYMBOLS).toContain(0xa9);
    expect(SYMBOLS).not.toContain(0x7f);
    expect(SYMBOLS).not.toContain(0x378);
    expect(subsetOf(0x2192)?.name).toBe('Arrows');
  });

  it('reads character codes in hex, with or without U+', () => {
    expect(parseCode('a9')).toBe(0xa9);
    expect(parseCode('U+2014')).toBe(0x2014);
    expect(parseCode('d800')).toBeNull();
    expect(parseCode('xyz')).toBeNull();
    expect(hexCode(0xa9)).toBe('00A9');
  });

  it('moves a used symbol to the front of the recent ones', () => {
    const recent = withRecent(DEFAULT_RECENT, '→');
    expect(recent[0]).toBe('→');
    expect(recent).toHaveLength(RECENT_COUNT);
    expect(withRecent(recent, '£').slice(0, 2)).toEqual(['£', '→']);
  });
});

describe('insertSymbol', () => {
  it('types over the selection in its formatting', () => {
    const next = apply(stateAt('Hello', 1, 3), insertSymbol('©'));
    const para = next?.doc.firstChild;
    expect(para?.textContent).toBe('©llo');
    expect(para?.firstChild?.marks.map((mark) => mark.type.name)).toEqual(['bold']);
  });

  it('sets the font picked in the dialog', () => {
    const next = apply(stateAt('Hi', 3), insertSymbol('☺', 'Segoe UI'));
    const smile = next?.doc.firstChild?.lastChild;
    expect(smile?.text).toBe('☺');
    expect(smile?.marks.find((mark) => mark.type.name === 'font')?.attrs.family).toBe('Segoe UI');
  });
});

describe('Alt+X', () => {
  it('turns a code before the cursor into its character', () => {
    expect(apply(stateAt('see 2192', 9), toggleCharacterCode)?.doc.textContent).toBe('see →');
    expect(apply(stateAt('xU+00A9', 8), toggleCharacterCode)?.doc.textContent).toBe('x©');
  });

  it('turns a character into its code', () => {
    expect(apply(stateAt('a →', 4), toggleCharacterCode)?.doc.textContent).toBe('a 2192');
  });

  it('keeps the formatting', () => {
    const next = apply(stateAt('2014', 5), toggleCharacterCode);
    expect(next?.doc.firstChild?.firstChild?.marks.map((mark) => mark.type.name)).toEqual(['bold']);
  });
});
