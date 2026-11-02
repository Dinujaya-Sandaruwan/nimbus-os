import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { applyList } from '../../shared/editor/lists';
import { selectionPara } from '../../shared/editor/paragraph';
import { createDocument } from '../../shared/model/document';
import { bulletLevels } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';
import type { ParaProps } from '../../shared/model/types';

import {
  isLineSpacing,
  nextStop,
  setLineSpacing,
  setShading,
  stepHanging,
  stepIndent,
  toggleSpace,
  wholeParagraphs,
} from './commands';

function stateOf(props: ParaProps = {}, style = 'Normal'): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style, props }, schema.text('Text')),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, 2) });
}

function run(state: EditorState, ...commands: Command[]): EditorState {
  let next = state;
  for (const command of commands) command(next, (tr) => (next = next.apply(tr)));
  return next;
}

const props = (state: EditorState) => state.doc.child(0).attrs.props as ParaProps;

describe('indents', () => {
  it('steps to the next half inch either way, never below the margin', () => {
    expect(nextStop(0, 1)).toBe(36);
    expect(nextStop(36, 1)).toBe(72);
    expect(nextStop(40, 1)).toBe(72);
    expect(nextStop(40, -1)).toBe(36);
    expect(nextStop(36, -1)).toBe(0);
    expect(nextStop(0, -1)).toBe(0);
  });

  it('increases and decreases the left indent', () => {
    const twice = run(stateOf(), stepIndent(1), stepIndent(1));
    expect(props(twice).indentLeft).toBe(72);
    expect(props(run(twice, stepIndent(-1), stepIndent(-1)))).toEqual({});
    expect(stepIndent(-1)(stateOf())).toBe(false);
  });

  it('moves list items a level instead of indenting them', () => {
    const listed = run(stateOf(), applyList(bulletLevels()), stepIndent(1));
    expect(listed.doc.child(0).attrs.num).toMatchObject({ level: 1 });
    expect(props(listed).indentLeft).toBeUndefined();
    expect(run(listed, stepIndent(-1)).doc.child(0).attrs.num).toMatchObject({ level: 0 });
  });

  it('hangs the text while the first line stays at the margin, and back', () => {
    const hung = run(stateOf(), stepHanging(1), stepHanging(1));
    expect(props(hung)).toEqual({ indentLeft: 72, indentFirst: -72 });
    const back = run(hung, stepHanging(-1));
    expect(props(back)).toEqual({ indentLeft: 36, indentFirst: -36 });
    expect(props(run(back, stepHanging(-1)))).toEqual({});
    expect(stepHanging(-1)(stateOf())).toBe(false);
  });
});

describe('shading', () => {
  const select = (state: EditorState, from: number, to: number) =>
    state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to)));

  it('shades the paragraph at a cursor or when it is all selected', () => {
    const shaded = run(stateOf(), setShading('accent1'));
    expect(props(shaded)).toEqual({ shading: 'accent1' });
    const whole = run(select(stateOf(), 1, 5), setShading('#ff0000'));
    expect(props(whole)).toEqual({ shading: '#ff0000' });
    expect(props(run(shaded, setShading('auto')))).toEqual({});
  });

  it('shades only the selected text inside a paragraph', () => {
    const state = select(stateOf(), 2, 4);
    expect(wholeParagraphs(state)).toBe(false);
    const shaded = run(state, setShading('accent2'));
    expect(props(shaded)).toEqual({});
    expect(shaded.doc.rangeHasMark(2, 4, schema.marks.shading)).toBe(true);
    expect(shaded.doc.rangeHasMark(1, 2, schema.marks.shading)).toBe(false);
    const cleared = run(shaded, setShading('auto'));
    expect(cleared.doc.rangeHasMark(1, 5, schema.marks.shading)).toBe(false);
  });
});

describe('spacing', () => {
  it("sets line spacing over the style's and reads it back", () => {
    const double = run(stateOf(), setLineSpacing(2));
    expect(props(double)).toEqual({ line: 2 });
    expect(isLineSpacing(selectionPara(double), 2)).toBe(true);
    expect(isLineSpacing(selectionPara(stateOf()), 1)).toBe(false);
    expect(isLineSpacing({ line: 12, lineRule: 'exact' }, 12)).toBe(false);
  });

  it('adds space before a paragraph and takes it away', () => {
    const spaced = run(stateOf(), toggleSpace('spaceBefore'));
    expect(props(spaced)).toEqual({ spaceBefore: 12 });
    expect(props(run(spaced, toggleSpace('spaceBefore')))).toEqual({});
    // Normal has 8 pt after, so the first toggle removes it.
    expect(props(run(stateOf(), toggleSpace('spaceAfter')))).toEqual({ spaceAfter: 0 });
  });
});
