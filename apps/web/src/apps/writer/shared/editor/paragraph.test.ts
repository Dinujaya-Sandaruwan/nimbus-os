import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../model/document';
import { schema } from '../model/schema';
import type { ParaProps } from '../model/types';

import { resetPara, selectedParagraphs, selectionPara, setPara, updatePara } from './paragraph';

function stateOf(paragraphs: readonly PMNode[], from: number, to = from): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, paragraphs);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

const para = (text: string, style = 'Normal', props: ParaProps = {}) =>
  schema.nodes.paragraph.create({ style, props }, schema.text(text));

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

const props = (state: EditorState, index: number) =>
  state.doc.child(index).attrs.props as ParaProps;

describe('paragraph formatting', () => {
  it('sets formatting on every selected paragraph and reads it back', () => {
    // "one" is 1–4, "two" starts at 6.
    const state = stateOf([para('one'), para('two'), para('three')], 2, 7);
    expect(selectedParagraphs(state)).toHaveLength(2);
    const centred = run(state, setPara({ align: 'center' }));
    expect(props(centred, 0)).toEqual({ align: 'center' });
    expect(props(centred, 1)).toEqual({ align: 'center' });
    expect(props(centred, 2)).toEqual({});
    expect(selectionPara(centred).align).toBe('center');
  });

  it('leaves out what the selected paragraphs disagree on', () => {
    const state = stateOf([para('one', 'Normal', { align: 'right' }), para('two')], 2, 7);
    const shared = selectionPara(state);
    expect(shared.align).toBeUndefined();
    expect(shared.spaceAfter).toBe(8);
  });

  it("drops a property set back to the style's value", () => {
    const state = stateOf([para('Quote', 'Quote', { align: 'left', spaceAfter: 20 })], 2);
    const next = run(state, setPara({ align: 'center', spaceAfter: null }));
    expect(props(next, 0)).toEqual({});
    expect(selectionPara(next).align).toBe('center');
  });

  it('gives each paragraph its own patch, and fails when nothing changes', () => {
    const state = stateOf([para('a', 'Normal', { indentLeft: 36 }), para('b')], 1, 4);
    const next = run(
      state,
      updatePara((current) => ({ indentLeft: (current.indentLeft ?? 0) + 36 })),
    );
    expect(props(next, 0).indentLeft).toBe(72);
    expect(props(next, 1).indentLeft).toBe(36);
    expect(setPara({ align: 'left' })(stateOf([para('a')], 1))).toBe(false);
  });

  it('resets paragraphs to their style', () => {
    const state = stateOf([para('a', 'Normal', { align: 'right', indentLeft: 36 })], 1);
    expect(props(run(state, resetPara), 0)).toEqual({});
    expect(resetPara(stateOf([para('a')], 1))).toBe(false);
  });
});
