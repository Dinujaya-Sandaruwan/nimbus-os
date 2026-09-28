import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../model/document';
import { schema } from '../model/schema';

import { focusKey, inactiveSelection, inactiveSelectionPlugin } from './inactiveSelection';

function stateOf(from: number, to: number) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style: 'Normal' }, schema.text('Some text')),
  ]);
  return EditorState.create({
    doc,
    selection: TextSelection.create(doc, from, to),
    plugins: [inactiveSelectionPlugin()],
  });
}

describe('inactiveSelection', () => {
  it('paints the selection only while the document is out of focus', () => {
    const state = stateOf(1, 5);
    expect(inactiveSelection(state).find()).toHaveLength(1);
    const focused = state.apply(state.tr.setMeta(focusKey, true));
    expect(inactiveSelection(focused).find()).toHaveLength(0);
  });

  it('paints nothing for a bare cursor', () => {
    expect(inactiveSelection(stateOf(3, 3)).find()).toHaveLength(0);
  });
});
