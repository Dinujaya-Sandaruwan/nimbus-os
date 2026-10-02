import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../model/document';
import { schema } from '../model/schema';

import { setRun } from './format';
import { MultiSelection } from './multiSelection';

function start() {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style: 'Normal' }, schema.text('alpha beta')),
    schema.nodes.paragraph.create({ style: 'Normal' }, schema.text('gamma delta')),
  ]);
  // "alpha" is 1–6, "delta" 19–24.
  const selection = MultiSelection.create(doc, [
    { from: 1, to: 6 },
    { from: 19, to: 24 },
  ]);
  return EditorState.create({ doc, selection: selection ?? undefined });
}

describe('MultiSelection', () => {
  it('is a text selection when there is only one piece, and nothing with none', () => {
    const { doc } = start();
    expect(MultiSelection.create(doc, [{ from: 1, to: 6 }])).toBeInstanceOf(TextSelection);
    expect(MultiSelection.create(doc, [{ from: 3, to: 3 }])).toBeNull();
  });

  it('formats and deletes every piece', () => {
    let state = start();
    expect(state.selection.ranges).toHaveLength(2);
    setRun({ bold: true })(state, (tr) => (state = state.apply(tr)));
    const bold: string[] = [];
    state.doc.descendants((node) => {
      if (node.isText && node.marks.some((mark) => mark.type === schema.marks.bold))
        bold.push(node.text ?? '');
    });
    expect(bold).toEqual(['alpha', 'delta']);
    state = state.apply(state.tr.deleteSelection());
    expect(state.doc.textBetween(0, state.doc.content.size, '|')).toBe(' beta|gamma ');
  });

  it('follows edits before its pieces, and copies them as paragraphs', () => {
    let state = start();
    state = state.apply(state.tr.insertText('> ', 1, 1));
    expect(state.selection.ranges.map(({ $from, $to }) => [$from.pos, $to.pos])).toEqual([
      [3, 8],
      [21, 26],
    ]);
    const copied = state.selection.content().content;
    expect(copied.childCount).toBe(2);
    expect(copied.child(1).textContent).toBe('delta');
  });

  it('round-trips through JSON', () => {
    const state = start();
    const json = state.selection.toJSON() as { type: string };
    expect(json.type).toBe('multi');
    expect(MultiSelection.fromJSON(state.doc, json as never).eq(state.selection)).toBe(true);
  });
});
