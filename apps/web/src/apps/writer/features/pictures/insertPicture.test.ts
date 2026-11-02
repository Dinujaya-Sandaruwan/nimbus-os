import { EditorState, NodeSelection, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';
import { schema } from '../../shared/model/schema';

import { insertPicture, pictureSize } from './insertPicture';

function stateAt(text: string, from: number, to = from) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style: 'Normal' }, schema.text(text)),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

function insert(state: EditorState, width = 40, height = 20) {
  let next = state;
  insertPicture({ src: 'data:image/png;base64,', width, height })(
    state,
    (tr) => (next = state.apply(tr)),
  );
  return next;
}

describe('pictureSize', () => {
  it('keeps a picture that fits at 96 dpi, and scales down one that does not', () => {
    expect(pictureSize({ width: 96, height: 48 }, 600)).toEqual({ width: 72, height: 36 });
    expect(pictureSize({ width: 1200, height: 600 }, 600)).toEqual({ width: 450, height: 225 });
    expect(pictureSize({ width: 1200, height: 600 }, null)).toEqual({ width: 900, height: 450 });
  });
});

describe('insertPicture', () => {
  it('puts the picture in place of the selection and selects it', () => {
    const next = insert(stateAt('one two', 4, 5));
    const paragraph = next.doc.child(0);
    expect(paragraph.childCount).toBe(3);
    expect(paragraph.child(1).type).toBe(schema.nodes.image);
    expect(paragraph.textContent).toBe('onetwo');
    expect(next.selection).toBeInstanceOf(NodeSelection);
    expect((next.selection as NodeSelection).node.attrs.name).toBe('Picture 1');
  });

  it('fits a wide picture to the text width and numbers the next', () => {
    const first = insert(stateAt('ab', 2));
    const next = insert(first, 4000, 1000);
    const image = (next.selection as NodeSelection).node;
    const width = textWidth(docAttrs(next.doc).page);
    expect(image.attrs.width).toBeCloseTo(width, 1);
    expect(image.attrs.height).toBeCloseTo(width / 4, 1);
    expect(image.attrs.name).toBe('Picture 2');
  });
});
