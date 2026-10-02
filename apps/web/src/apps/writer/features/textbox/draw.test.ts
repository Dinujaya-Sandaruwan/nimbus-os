import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { drawTextBoxPlugin, insertDrawnBox, isDrawing, startDrawing, stopDrawing } from './draw';
import { insertTextBox } from './textBox';

const { paragraph, text_box } = schema.nodes;

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

function twoParagraphs() {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    paragraph.create(null, schema.text('First')),
    paragraph.create(null, schema.text('Second')),
  ]);
  return EditorState.create({ doc, plugins: [drawTextBoxPlugin()] });
}

describe('drawing text boxes', () => {
  it('start from the menu and stop with Escape', () => {
    const state = twoParagraphs();
    expect(isDrawing(state)).toBe(false);
    expect(stopDrawing(state)).toBe(false);
    const drawing = apply(state, startDrawing);
    expect(drawing && isDrawing(drawing)).toBe(true);
    const stopped = drawing && apply(drawing, stopDrawing);
    expect(stopped && isDrawing(stopped)).toBe(false);
  });

  it('don’t start inside a text box', () => {
    const inBox = apply(twoParagraphs(), insertTextBox('simple'));
    expect(inBox && startDrawing(inBox)).toBe(false);
  });

  it('go in front of the text, empty, with the cursor in them', () => {
    const drawing = apply(twoParagraphs(), startDrawing);
    const second = 7;
    const drawn =
      drawing && apply(drawing, insertDrawnBox(second, { x: 30, y: 4, width: 100, height: 50 }));
    const box = drawn?.doc.child(1);
    expect(box?.type).toBe(text_box);
    expect(box?.attrs).toMatchObject({ wrap: 'front', x: 30, y: 4, width: 100, height: 50 });
    expect(box?.textContent).toBe('');
    expect(drawn?.selection).toBeInstanceOf(TextSelection);
    expect(drawn?.selection.$from.parent.type).toBe(paragraph);
    expect(drawn?.selection.$from.node(1).type).toBe(text_box);
    expect(drawn && isDrawing(drawn)).toBe(false);
    expect(drawing && insertDrawnBox(second + 1, {})(drawing)).toBe(false);
  });
});
