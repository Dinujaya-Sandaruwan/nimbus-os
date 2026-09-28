import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { MultiSelection } from '../../shared/editor/multiSelection';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { selectSimilarText, similarText } from './similar';

const bold = schema.marks.bold.create();
const comment = schema.marks.comment.create({ id: 'a' });

function stateAt(pos: number, to = pos) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    // "one " 1–5, "two" 5–8 bold, " three" 8–14.
    schema.nodes.paragraph.create({ style: 'Normal' }, [
      schema.text('one '),
      schema.text('two', [bold]),
      schema.text(' three'),
    ]),
    // "four " 16–21 commented, "five" 21–25 bold.
    schema.nodes.paragraph.create({ style: 'Normal' }, [
      schema.text('four ', [comment]),
      schema.text('five', [bold]),
    ]),
    schema.nodes.paragraph.create({ style: 'Heading1' }, schema.text('six')),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, pos, to) });
}

const texts = (state: EditorState) =>
  similarText(state).map(({ from, to }) => state.doc.textBetween(from, to));

describe('similarText', () => {
  it('finds text with the same marks in paragraphs of the same style', () => {
    expect(texts(stateAt(6, 7))).toEqual(['two', 'five']);
    expect(texts(stateAt(2))).toEqual(['one ', ' three', 'four ']);
    expect(texts(stateAt(28))).toEqual(['six']);
  });

  it('selects every piece at once', () => {
    let state = stateAt(6, 7);
    selectSimilarText(state, (tr) => (state = state.apply(tr)));
    expect(state.selection).toBeInstanceOf(MultiSelection);
    expect(state.selection.ranges).toHaveLength(2);
  });
});
