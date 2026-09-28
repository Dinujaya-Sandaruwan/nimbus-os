import { EditorState, NodeSelection, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { equationAt, insertBuiltInEquation, insertEquation, isDisplay } from './equations';

const { paragraph } = schema.nodes;

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

function withText(text: string, from = 1, to = from) {
  const blank = createDocument({ locale: 'en-US' });
  const content = text ? schema.text(text) : undefined;
  const doc = blank.type.create(blank.attrs, [paragraph.create(null, content)]);
  const state = EditorState.create({ doc });
  return state.apply(state.tr.setSelection(TextSelection.create(doc, from, to)));
}

describe('equations', () => {
  it('goes in at the cursor, selected to type in', () => {
    const state = apply(withText('So is', 4), insertEquation());
    expect(state?.selection).toBeInstanceOf(NodeSelection);
    expect(state && equationAt(state)).toMatchObject({ pos: 4, node: { attrs: { latex: '' } } });
    expect(state?.doc.firstChild?.textContent).toBe('So is');
    expect(state && isDisplay(state.doc.resolve(4))).toBe(false);
  });

  it('turns selected text into the equation', () => {
    const state = apply(withText('Area a^2 here', 6, 9), insertEquation());
    expect(state && equationAt(state)?.node.attrs.latex).toBe('a^2');
    expect(state?.doc.firstChild?.childCount).toBe(3);
  });

  it('puts a built-in equation on a line of its own', () => {
    const own = apply(withText('Text', 3), insertBuiltInEquation('a^2+b^2=c^2'));
    expect(own?.doc.childCount).toBe(2);
    expect(own && equationAt(own)).toMatchObject({ pos: 7 });
    expect(own && isDisplay(own.doc.resolve(7))).toBe(true);

    const empty = apply(withText(''), insertBuiltInEquation('x'));
    expect(empty?.doc.childCount).toBe(1);
    expect(empty && equationAt(empty)?.pos).toBe(1);
  });

  it('goes after the equation selected, not inside it', () => {
    const first = apply(withText('Text', 5), insertEquation('x'));
    const second = first && apply(first, insertEquation());
    expect(second?.doc.firstChild?.childCount).toBe(3);
    expect(second?.doc.firstChild?.child(1).attrs.latex).toBe('x');
    expect(second && equationAt(second)).toMatchObject({ pos: 6, node: { attrs: { latex: '' } } });
  });
});
