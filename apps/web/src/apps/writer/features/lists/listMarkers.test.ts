import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { applyList, setListLevel } from '../../shared/editor/lists';
import { createDocument } from '../../shared/model/document';
import { bulletLevels, numberLevels } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';

import { listDecorations, listIndents, listMarkers } from './listMarkers';

const para = (text: string) => schema.nodes.paragraph.create(null, schema.text(text));

function stateOf(paragraphs: readonly PMNode[]): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  return EditorState.create({ doc: blank.type.create(blank.attrs, paragraphs) });
}

function run(state: EditorState, command: Command, from: number, to = from): EditorState {
  const selected = state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
  let next = selected;
  command(selected, (tr) => (next = selected.apply(tr)));
  return next;
}

// "one" is 1–4, "two" 6–9, "three" 11–16, "four" 18–22.
const four = () => [para('one'), para('two'), para('three'), para('four')];

describe('list markers', () => {
  it('numbers list paragraphs in order, by level, skipping the rest', () => {
    let state = run(stateOf(four()), applyList(numberLevels()), 2, 12);
    state = run(state, setListLevel(1), 7);
    const markers = listMarkers(state.doc);
    expect(markers.map(({ pos, text }) => [pos, text])).toEqual([
      [0, '1.'],
      [5, 'a.'],
      [10, '2.'],
    ]);
    expect(markers[1]?.level.indent).toBe(72);
  });

  it('draws nothing in a document without lists', () => {
    expect(listMarkers(stateOf(four()).doc)).toEqual([]);
    expect(listDecorations(stateOf(four()).doc).find()).toEqual([]);
  });

  it('indents by the level unless the paragraph sets its own', () => {
    const [level] = bulletLevels();
    expect(listIndents(level!, {})).toEqual({ 'margin-left': '36pt', 'text-indent': '-18pt' });
    expect(listIndents(level!, { indentLeft: 10 })).toEqual({ 'text-indent': '-18pt' });
    expect(listIndents(level!, { indentLeft: 10, indentFirst: 0 })).toEqual({});
  });

  it('puts a marker and the indents on each list paragraph', () => {
    const state = run(stateOf(four()), applyList(bulletLevels()), 2, 7);
    const decorations = listDecorations(state.doc).find();
    const spans = decorations.map(({ from, to }) => [from, to]);
    expect(spans.sort(([a = 0], [b = 0]) => a - b)).toEqual([
      [0, 5],
      [1, 1],
      [5, 10],
      [6, 6],
    ]);
  });
});
