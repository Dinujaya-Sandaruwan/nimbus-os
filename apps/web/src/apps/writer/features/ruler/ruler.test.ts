import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { pageOf } from '../../shared/editor/pageSetup';
import { paragraphPara } from '../../shared/editor/paragraph';
import { createDocument, docAttrs } from '../../shared/model/document';
import { addList, bulletLevels, emptyNumbering } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';
import type { ParaProps, TabStop } from '../../shared/model/types';
import { PT_PER_CM } from '../../shared/model/units';

import { addStop, moveStop, removeStop, setIndents, setMargin } from './commands';
import {
  defaultStops,
  dragIndent,
  LINE_ROOM,
  markerAt,
  nextTabKind,
  paragraphIndents,
  rulerScale,
  rulerTicks,
} from './ruler';

const para = (text: string, props: ParaProps = {}) =>
  schema.nodes.paragraph.create({ props }, schema.text(text));

function stateOf(paragraphs: readonly PMNode[], from = 1): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, paragraphs);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from) });
}

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

const props = (state: EditorState) => state.doc.child(0).attrs.props as ParaProps;
const stop = (pos: number, align: TabStop['align'] = 'left'): TabStop => ({
  pos,
  align,
  leader: 'none',
});

describe('the rulers’ marks', () => {
  it('marks inches in eighths, numbering each inch away from the margin both ways', () => {
    const ticks = rulerTicks(rulerScale('in'), -72, 144);
    expect(ticks.find((tick) => tick.pos === -72)).toEqual({ pos: -72, level: 0, label: '1' });
    expect(ticks.find((tick) => tick.pos === 36)).toEqual({ pos: 36, level: 1 });
    expect(ticks.find((tick) => tick.pos === 9)).toEqual({ pos: 9, level: 2 });
    expect(ticks.find((tick) => tick.pos === 144)?.label).toBe('2');
    // The margin itself carries no mark.
    expect(ticks.some((tick) => tick.pos === 0)).toBe(false);
    expect(ticks).toHaveLength(8 + 16 - 1 + 1);
  });

  it('marks centimetres in quarters', () => {
    const ticks = rulerTicks(rulerScale('cm'), 0, 2 * PT_PER_CM);
    expect(ticks.map((tick) => tick.level)).toEqual([2, 1, 2, 0, 2, 1, 2, 0]);
    expect(ticks.at(-1)?.label).toBe('2');
  });

  it('marks default stops past the left indent and the last stop', () => {
    expect(defaultStops(36, 0, 150)).toEqual([36, 72, 108, 144]);
    expect(defaultStops(36, 80, 150)).toEqual([108, 144]);
    expect(defaultStops(36, 72, 150)).toEqual([108, 144]);
    expect(defaultStops(0, 0, 150)).toEqual([]);
  });

  it('cycles the kinds of stop at the corner', () => {
    expect(nextTabKind('left')).toBe('center');
    expect(nextTabKind('bar')).toBe('left');
  });
});

describe('dragging indent markers', () => {
  const indents = { left: 36, right: 0, first: -18 };
  const width = 468;

  it('moves the first line alone, the other lines alone, or both', () => {
    expect(dragIndent(indents, 'first', 54, width)).toEqual({ left: 36, right: 0, first: 18 });
    // Hanging: the other lines move, the first line stays at 18.
    expect(dragIndent(indents, 'hanging', 72, width)).toEqual({ left: 72, right: 0, first: -54 });
    expect(dragIndent(indents, 'left', 72, width)).toEqual({ left: 72, right: 0, first: -18 });
    expect(dragIndent(indents, 'right', 400, width)).toEqual({ left: 36, right: 68, first: -18 });
    expect(markerAt(indents, 'first', width)).toBe(18);
    expect(markerAt(indents, 'right', width)).toBe(width);
  });

  it('stops each side short of the other', () => {
    const narrow = { left: 0, right: 100, first: 0 };
    expect(dragIndent(narrow, 'left', 460, width).left).toBe(width - 100 - LINE_ROOM);
    expect(dragIndent({ left: 200, right: 0, first: 0 }, 'right', 10, width).right).toBe(
      width - 200 - LINE_ROOM,
    );
  });

  it('reads a list paragraph’s indents from its level unless it sets its own', () => {
    const { numbering, numId } = addList(emptyNumbering(), bulletLevels());
    const listed = schema.nodes.paragraph.create({ num: { numId, level: 0 } }, schema.text('a'));
    const blank = createDocument({ locale: 'en-US' });
    const doc = blank.type.create({ ...blank.attrs, numbering }, [listed]);
    const { styles } = docAttrs(doc);
    const node = doc.child(0);
    expect(paragraphIndents(node, paragraphPara(styles, node), styles, numbering)).toEqual({
      left: 36,
      right: 0,
      first: -18,
    });
  });
});

describe('what the rulers change', () => {
  it('sets the indents dragged to', () => {
    const next = run(stateOf([para('text')]), setIndents({ left: 36, right: 18, first: -18 }));
    expect(props(next)).toEqual({ indentLeft: 36, indentRight: 18, indentFirst: -18 });
  });

  it('sets, moves and takes off tab stops', () => {
    let state = run(stateOf([para('text')]), addStop(72, 'center'));
    expect(props(state).tabs).toEqual([stop(72, 'center')]);
    state = run(state, moveStop(72, stop(108, 'center')));
    expect(props(state).tabs).toEqual([stop(108, 'center')]);
    state = run(state, removeStop(108));
    expect(props(state).tabs).toBeUndefined();
  });

  it('sets a margin that leaves room for text, and refuses one that doesn’t', () => {
    const state = stateOf([para('text')]);
    expect(pageOf(run(state, setMargin('left', 54))).margins.left).toBe(54);
    expect(setMargin('left', pageOf(state).width)(state)).toBe(false);
  });
});
