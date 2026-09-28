import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { insertBlankPage } from './blankPage';

describe('insertBlankPage', () => {
  it('puts an empty page at the cursor, with the cursor on it', () => {
    const blank = createDocument({ locale: 'en-US' });
    const doc = blank.type.create(blank.attrs, [
      schema.nodes.paragraph.create({ style: 'Normal' }, schema.text('beforeafter')),
    ]);
    let state = EditorState.create({ doc, selection: TextSelection.create(doc, 7) });
    insertBlankPage(state, (tr) => (state = state.apply(tr)));
    const blocks: string[] = [];
    state.doc.forEach((node) =>
      blocks.push(node.type.name === 'page_break' ? '|' : node.textContent),
    );
    expect(blocks).toEqual(['before', '|', '', '|', 'after']);
    expect(state.selection.$head.index(0)).toBe(2);
  });
});
