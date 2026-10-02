import { EditorState, type Transaction } from 'prosemirror-state';
import { DecorationSet } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';

import { RELAYOUT } from '../../shared/editor/layout';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { formattingMarks, marksDecorations, marksShown, toggleMarks } from './formattingMarks';

function docOf(...content: Parameters<typeof schema.nodes.paragraph.create>[1][]) {
  const blank = createDocument({ locale: 'en-US' });
  return blank.type.create(
    blank.attrs,
    content.map((inline) => schema.nodes.paragraph.create({}, inline)),
  );
}

/** Each decoration as its class, or its widget's key, from the start. */
function marks(doc: ReturnType<typeof docOf>): string[] {
  return marksDecorations(doc)
    .find()
    .map((deco) => {
      const spec = deco.spec as { key?: string };
      const attrs = (deco as unknown as { type: { attrs?: { class?: string } } }).type.attrs;
      return `${deco.from}:${spec.key ?? attrs?.class ?? ''}`;
    });
}

describe('formatting marks', () => {
  it('ends each paragraph with a mark and marks each space', () => {
    expect(marks(docOf(schema.text('a b c'), null))).toEqual([
      '2:w-mark-space',
      '4:w-mark-nbsp',
      '6:para',
      '8:para',
    ]);
  });

  it('marks line breaks before them', () => {
    const doc = docOf([schema.text('a'), schema.nodes.hard_break.create(), schema.text('b')]);
    expect(marks(doc)).toEqual(['2:break', '4:para']);
  });

  it('toggles without an undo step, and has the pages measured again', () => {
    const plugin = formattingMarks();
    let state = EditorState.create({ doc: docOf(schema.text('a b')), plugins: [plugin] });
    let sent: Transaction | undefined;
    const toggle = () =>
      toggleMarks(state, (tr) => {
        sent = tr;
        state = state.apply(tr);
      });
    const shown = () => (plugin.getState(state) as { decorations: DecorationSet }).decorations;
    expect(marksShown(state)).toBe(false);
    toggle();
    expect(marksShown(state)).toBe(true);
    expect(sent?.getMeta(RELAYOUT)).toBe(true);
    expect(sent?.getMeta('addToHistory')).toBe(false);
    expect(shown().find()).toHaveLength(2);
    // Typing adds the new space's mark.
    state = state.apply(state.tr.insertText(' d', 4));
    expect(shown().find()).toHaveLength(3);
    toggle();
    expect(marksShown(state)).toBe(false);
    expect(shown()).toBe(DecorationSet.empty);
  });
});
