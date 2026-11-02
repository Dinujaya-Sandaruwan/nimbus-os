import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { splitParagraph } from '../../shared/editor/base';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { ParaProps } from '../../shared/model/types';

import { currentDropCap, dropCapDecorations, firstLetter, setDropCap } from './dropCap';

const { paragraph } = schema.nodes;

function stateWith(...paragraphs: ReturnType<typeof paragraph.create>[]) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, paragraphs);
  return EditorState.create({ doc, selection: TextSelection.create(doc, 3) });
}

const drop = { mode: 'drop', lines: 3, distance: 0 } as const;

describe('drop caps', () => {
  it('drops the first letter of the paragraph at the cursor', () => {
    const state = stateWith(
      paragraph.create(null, schema.text('Once upon a time')),
      paragraph.create(null, schema.text('Next')),
    );
    expect(currentDropCap(state)).toBeNull();
    let next = state;
    expect(setDropCap(drop)(state, (tr) => (next = state.apply(tr)))).toBe(true);
    expect(next.doc.firstChild?.attrs.props).toEqual({ dropCap: drop });
    expect(next.doc.lastChild?.attrs.props).toEqual({});
    expect(currentDropCap(next)).toEqual(drop);

    const off = next.apply(next.tr);
    let cleared = off;
    setDropCap(null)(off, (tr) => (cleared = off.apply(tr)));
    expect(cleared.doc.firstChild?.attrs.props).toEqual({});
  });

  it('can’t drop what isn’t a letter, or in a list', () => {
    expect(currentDropCap(stateWith(paragraph.create(null, schema.text(' leading'))))).toBe(
      undefined,
    );
    const listed = paragraph.create({ num: { numId: 1, ilvl: 0 } }, schema.text('Item'));
    expect(currentDropCap(stateWith(listed))).toBe(undefined);
  });

  it('takes the letter with its formatting', () => {
    const bold = schema.marks.bold.create();
    const letter = firstLetter(paragraph.create(null, schema.text('Émile', [bold])));
    expect(letter?.text).toBe('É');
    expect(letter?.marks).toEqual([bold]);
  });

  it('draws the letter large, a copy in the margin with the one in the text hidden', () => {
    const doc = stateWith(
      paragraph.create({ props: { dropCap: { ...drop, mode: 'margin' } } }, schema.text('Hi')),
    ).doc;
    const found = dropCapDecorations(doc).find();
    expect(found.map((item) => [item.from, item.to])).toEqual([
      [0, 4],
      [1, 1],
      [1, 2],
    ]);
    const dropped = stateWith(
      paragraph.create({ props: { dropCap: drop } }, schema.text('Hi')),
    ).doc;
    expect(
      dropCapDecorations(dropped)
        .find()
        .map((item) => [item.from, item.to]),
    ).toEqual([[0, 4]]);
  });

  it('leaves the drop cap behind when Enter splits the paragraph', () => {
    const state = stateWith(paragraph.create({ props: { dropCap: drop } }, schema.text('Hello')));
    let next = state;
    splitParagraph(state, (tr) => (next = state.apply(tr)));
    expect((next.doc.firstChild?.attrs.props as ParaProps).dropCap).toEqual(drop);
    expect((next.doc.lastChild?.attrs.props as ParaProps).dropCap).toBeUndefined();
  });
});
