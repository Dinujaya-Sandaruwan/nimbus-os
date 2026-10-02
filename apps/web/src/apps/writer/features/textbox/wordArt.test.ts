import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { directRun } from '../../shared/model/runs';
import { schema } from '../../shared/model/schema';
import { WORD_ART } from '../../shared/model/textEffects';

import { insertTextBox } from './textBox';
import { insertWordArt, WORD_ART_SIZE, WORD_ART_TEXT } from './wordArt';

const { paragraph, text_box } = schema.nodes;
const [style] = WORD_ART;
if (!style) throw new Error('no WordArt styles');

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

function withText(from?: number, to?: number) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [paragraph.create(null, schema.text('Big words'))]);
  const state = EditorState.create({ doc });
  return from === undefined
    ? state
    : state.apply(state.tr.setSelection(TextSelection.create(doc, from, to)));
}

describe('WordArt', () => {
  it('goes in front of the text with no fill or outline, its placeholder selected', () => {
    const state = apply(withText(), insertWordArt(style));
    const box = state?.doc.child(0);
    expect(box?.type).toBe(text_box);
    expect(box?.attrs).toMatchObject({ wrap: 'front', fill: null, line: null });
    expect(box?.textContent).toBe(WORD_ART_TEXT);
    expect(state?.doc.textBetween(state.selection.from, state.selection.to)).toBe(WORD_ART_TEXT);
    const text = box?.firstChild?.firstChild;
    expect(text && directRun(text.marks)).toEqual({ size: WORD_ART_SIZE, ...style.run });
    expect(box?.firstChild?.attrs.props).toMatchObject({ align: 'center' });
  });

  it('takes the selected text out of the paragraph', () => {
    const state = apply(withText(5, 10), insertWordArt(style));
    expect(state?.doc.child(0).textContent).toBe('words');
    expect(state?.doc.child(1).textContent).toBe('Big ');
  });

  it('doesn’t go inside a text box', () => {
    const inBox = apply(withText(), insertTextBox('simple'));
    expect(inBox && insertWordArt(style)(inBox)).toBe(false);
  });
});
