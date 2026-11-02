import { EditorState, NodeSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { DEFAULT_BOX } from '../../shared/model/box';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { MIN_SIZE, placeBox, resized } from './placeBox';

const { paragraph, text_box } = schema.nodes;

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

/** Two paragraphs with a box anchored to the first, at 0. */
function withBox() {
  const blank = createDocument({ locale: 'en-US' });
  const box = text_box.create({ ...DEFAULT_BOX, x: 10, y: 5 }, [
    paragraph.create(null, schema.text('Box')),
  ]);
  const doc = blank.type.create(blank.attrs, [
    box,
    paragraph.create(null, schema.text('First')),
    paragraph.create(null, schema.text('Second')),
  ]);
  return EditorState.create({ doc });
}

describe('moving and sizing text boxes', () => {
  it('keep the opposite edge put when sized from the top or left', () => {
    const box = { ...DEFAULT_BOX, width: 100, x: 20, y: 10 };
    expect(resized(box, 'se', 30, 12, 40)).toEqual({ width: 130, height: 52 });
    expect(resized(box, 'nw', 30, 12, 40)).toEqual({ width: 70, x: 50, height: 28, y: 22 });
    expect(resized(box, 'e', -500, 0, 40)).toEqual({ width: MIN_SIZE });
    expect(resized(box, 'w', 500, 0, 40)).toEqual({ width: MIN_SIZE, x: 20 + 100 - MIN_SIZE });
  });

  it('stay anchored where they are, or move to the block they’re dropped by', () => {
    const state = withBox();
    const size = state.doc.child(0).nodeSize;

    const kept = apply(state, placeBox(0, { x: 40, height: 60 }, size));
    expect(kept?.doc.child(0).attrs).toMatchObject({ x: 40, y: 5, height: 60 });
    expect((kept?.selection as NodeSelection).from).toBe(0);

    const second = size + state.doc.child(1).nodeSize;
    const moved = apply(state, placeBox(0, { y: 2 }, second));
    expect(moved?.doc.child(0).textContent).toBe('First');
    expect(moved?.doc.child(1).type).toBe(text_box);
    expect(moved?.doc.child(1).attrs).toMatchObject({ x: 10, y: 2 });
    expect(moved?.selection).toBeInstanceOf(NodeSelection);
    expect((moved?.selection as NodeSelection).node.type).toBe(text_box);
  });

  it('need a box at the position', () => {
    const state = withBox();
    expect(placeBox(state.doc.child(0).nodeSize, { x: 1 }, null)(state)).toBe(false);
  });
});
