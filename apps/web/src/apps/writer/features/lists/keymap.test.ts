import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { applyList } from '../../shared/editor/lists';
import { createDocument } from '../../shared/model/document';
import { bulletLevels } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';
import type { NumRef } from '../../shared/model/types';

import { dropMarker, endList, shiftLevel } from './keymap';

const para = (text: string) =>
  schema.nodes.paragraph.create(null, text ? schema.text(text) : undefined);

/** "one" is 1–4, "two" 6–9, then an empty paragraph at 11. */
function listed(): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [para('one'), para('two'), para('')]);
  const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1, 11) });
  let next = state;
  applyList(bulletLevels())(state, (tr) => (next = state.apply(tr)));
  return next;
}

function run(state: EditorState, command: Command, from: number, to = from) {
  const at = state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
  let next = at;
  const handled = command(at, (tr) => (next = at.apply(tr)));
  return { handled, state: next };
}

const num = (state: EditorState, index: number) =>
  state.doc.child(index).attrs.num as NumRef | null;

describe('list keys', () => {
  it('moves items between levels with Tab only at their start', () => {
    const deeper = run(listed(), shiftLevel(1), 6);
    expect(num(deeper.state, 1)?.level).toBe(1);
    expect(num(run(deeper.state, shiftLevel(-1), 6).state, 1)?.level).toBe(0);
    expect(run(listed(), shiftLevel(1), 7).handled).toBe(false);
    const both = run(listed(), shiftLevel(1), 2, 7).state;
    expect([num(both, 0)?.level, num(both, 1)?.level]).toEqual([1, 1]);
  });

  it('ends the list on Enter in an empty item, a level at a time', () => {
    const deeper = run(listed(), shiftLevel(1), 11).state;
    const up = run(deeper, endList, 11).state;
    expect(num(up, 2)?.level).toBe(0);
    expect(num(run(up, endList, 11).state, 2)).toBeNull();
    expect(run(listed(), endList, 7).handled).toBe(false);
  });

  it('takes the marker away with Backspace, keeping the text in place', () => {
    const { handled, state } = run(listed(), dropMarker, 6);
    expect(handled).toBe(true);
    expect(num(state, 1)).toBeNull();
    expect(state.doc.child(1).attrs.props).toEqual({ indentLeft: 36, indentFirst: 0 });
    expect(state.doc.child(1).attrs.style).toBe('Normal');
    expect(run(listed(), dropMarker, 7).handled).toBe(false);
  });
});
