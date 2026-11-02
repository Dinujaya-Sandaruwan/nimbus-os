import { EditorState, NodeSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { MAX_SIZE, setBoxAttrs, setBoxLine, setBoxSize } from './format';
import { MIN_SIZE } from './placeBox';
import { insertTextBox, selectTextBox } from './textBox';

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

function inBox() {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create(null, schema.text('Text')),
  ]);
  const state = apply(EditorState.create({ doc }), insertTextBox('simple'));
  if (!state) throw new Error('no box');
  return state;
}

const boxOf = (state: EditorState | null) => state?.doc.child(0).attrs;

describe('formatting text boxes', () => {
  it('change the box the cursor is in, keeping the selection', () => {
    const state = inBox();
    const filled = apply(state, setBoxAttrs({ fill: 'accent1', wrap: 'front' }));
    expect(boxOf(filled)).toMatchObject({ fill: 'accent1', wrap: 'front' });
    expect(filled?.selection.eq(state.selection)).toBe(true);
  });

  it('change a selected box, which stays selected', () => {
    const selected = apply(inBox(), selectTextBox);
    const unfilled = selected && apply(selected, setBoxAttrs({ fill: null }));
    expect(boxOf(unfilled)).toMatchObject({ fill: null });
    expect(unfilled?.selection).toBeInstanceOf(NodeSelection);
  });

  it('do nothing outside a box', () => {
    const blank = createDocument({ locale: 'en-US' });
    expect(setBoxAttrs({ fill: null })(EditorState.create({ doc: blank }))).toBe(false);
  });

  it('size within Word’s limits, a null height growing with the text', () => {
    const state = inBox();
    expect(boxOf(apply(state, setBoxSize({ width: 2 })))).toMatchObject({ width: MIN_SIZE });
    expect(boxOf(apply(state, setBoxSize({ height: 5000 })))).toMatchObject({ height: MAX_SIZE });
    const fixed = apply(state, setBoxSize({ height: 90 }));
    expect(boxOf(fixed)).toMatchObject({ height: 90 });
    expect(boxOf(fixed && apply(fixed, setBoxSize({ height: null })))).toMatchObject({
      height: null,
    });
  });

  it('keep the outline’s weight with a new colour, and its colour with a new weight', () => {
    const state = inBox();
    const red = apply(state, setBoxLine({ color: '#FF0000' }));
    expect(boxOf(red)).toMatchObject({ line: { width: 0.75, color: '#FF0000' } });
    const thick = red && apply(red, setBoxLine({ width: 3 }));
    expect(boxOf(thick)).toMatchObject({ line: { width: 3, color: '#FF0000' } });
    const none = thick && apply(thick, setBoxLine(null));
    expect(boxOf(none)).toMatchObject({ line: null });
    const back = none && apply(none, setBoxLine({ width: 1.5 }));
    expect(boxOf(back)).toMatchObject({ line: { width: 1.5, color: 'text1' } });
  });
});
