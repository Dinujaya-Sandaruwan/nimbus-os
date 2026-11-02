import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import { readDocx } from '../docx/read/docx';
import { writeDocx } from '../docx/write/docx';

import { insertCaption } from './caption';
import { fieldResult, updateFields } from './fields';

const para = (text: string) => schema.nodes.paragraph.create(null, schema.text(text));
const cell = (text: string) => schema.nodes.table_cell.create(null, para(text));
const stateOf = (...content: PMNode[]) =>
  EditorState.create({ doc: schema.nodes.doc.create(createDocument().attrs, content) });
const at = (state: EditorState, pos: number) =>
  state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos)));
const context = { now: new Date(0), fileName: 'x.docx' };

const run = (state: EditorState, command: ReturnType<typeof insertCaption>) => {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
};

const lines = (state: EditorState) => {
  const out: string[] = [];
  state.doc.forEach((node) => out.push(node.textContent));
  return out;
};

describe('captions', () => {
  it('goes below the paragraph, styled, with the cursor ready for its words', () => {
    const state = run(at(stateOf(para('one'), para('two')), 2), insertCaption('Figure'));
    expect(lines(state)).toEqual(['one', 'Figure 1: ', 'two']);
    expect(state.doc.child(1).attrs.style).toBe('Caption');
    expect(state.selection.$from.parent).toBe(state.doc.child(1));
    expect(state.selection.$from.parentOffset).toBe(state.doc.child(1).content.size);
  });

  it('numbers each label by its place, renumbering those after', () => {
    let state = stateOf(para('one'), para('two'));
    state = run(at(state, state.doc.child(0).nodeSize + 1), insertCaption('Figure'));
    state = run(at(state, 1), insertCaption('Figure'));
    state = run(at(state, 1), insertCaption('Equation'));
    expect(lines(state)).toEqual(['one', 'Equation 1: ', 'Figure 1: ', 'two', 'Figure 2: ']);
  });

  it('puts a table’s above it and a figure’s below', () => {
    const table = schema.nodes.table.create(null, schema.nodes.table_row.create(null, cell('c')));
    const base = stateOf(table, para('after'));
    const inCell = TextSelection.findFrom(base.doc.resolve(1), 1)?.from ?? 0;
    expect(lines(run(at(base, inCell), insertCaption('Table')))[0]).toBe('Table 1: ');
    expect(lines(run(at(base, inCell), insertCaption('Figure')))[1]).toBe('Figure 1: ');
  });

  it('updates with F9 after one is removed', () => {
    let state = stateOf(para('one'));
    state = run(at(state, 1), insertCaption('Figure'));
    state = run(at(state, 1), insertCaption('Figure'));
    const first = state.doc.child(1);
    const start = state.doc.child(0).nodeSize;
    state = state.apply(state.tr.delete(start, start + first.nodeSize));
    expect(lines(state)[1]).toBe('Figure 2: ');
    const fieldPos = state.doc.child(0).nodeSize + 1 + 'Figure '.length;
    const field = state.doc.nodeAt(fieldPos);
    expect(field && fieldResult(state, field, fieldPos, context)).toBe('1');
    const selected = state.apply(state.tr.setSelection(TextSelection.create(state.doc, fieldPos)));
    let updated = selected;
    updateFields(context)(selected, (tr) => (updated = selected.apply(tr)));
    expect(lines(updated)[1]).toBe('Figure 1: ');
  });

  it('survives a Word document', () => {
    const state = run(at(stateOf(para('one')), 1), insertCaption('Figure'));
    const again = readDocx(writeDocx(state.doc));
    const caption = again.child(1);
    expect(caption.attrs.style).toBe('Caption');
    expect(caption.textContent).toBe('Figure 1: ');
    expect(String(caption.child(1).attrs.instr)).toContain('SEQ Figure');
  });
});
