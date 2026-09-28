import { AllSelection, EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';
import { schema } from '../../shared/model/schema';

import { insertTable, type TableFit } from './insertTable';

const WINDOW: TableFit = { kind: 'window' };

function stateAt(texts: string[], pos: number) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(
    blank.attrs,
    texts.map((text) =>
      schema.nodes.paragraph.create({ style: 'Normal' }, text ? schema.text(text) : null),
    ),
  );
  return EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
}

function insert(state: EditorState, fit = WINDOW) {
  let next = state;
  insertTable(2, 3, fit)(state, (tr) => (next = state.apply(tr)));
  const blocks: string[] = [];
  next.doc.forEach((node) => blocks.push(node.type.name === 'table' ? '#' : node.textContent));
  return { next, blocks };
}

describe('insertTable', () => {
  it('puts the table between the halves of a paragraph, the cursor in its first cell', () => {
    const { next, blocks } = insert(stateAt(['beforeafter'], 7));
    expect(blocks).toEqual(['before', '#', 'after']);
    const table = next.doc.child(1);
    expect(table.childCount).toBe(2);
    expect(table.child(0).childCount).toBe(3);
    expect(next.selection.$head.node(-1).type.name).toBe('table_cell');
    expect(next.selection.$head.index(0)).toBe(1);
  });

  it('takes the place of everything under Select All', () => {
    const state = stateAt(['one', 'two'], 1);
    const all = state.apply(state.tr.setSelection(new AllSelection(state.doc)));
    expect(insert(all).blocks).toEqual(['#', '']);
  });

  it('goes before a paragraph the cursor starts, and after one it ends', () => {
    expect(insert(stateAt(['one', 'two'], 6)).blocks).toEqual(['one', '#', 'two']);
    expect(insert(stateAt(['one', 'two'], 4)).blocks).toEqual(['one', '#', 'two']);
  });

  it('always leaves a paragraph after the table', () => {
    expect(insert(stateAt(['end'], 4)).blocks).toEqual(['end', '#', '']);
    expect(insert(stateAt([''], 1)).blocks).toEqual(['#', '']);
  });

  it('splits the text width between the columns, or fits them to their contents', () => {
    const { next } = insert(stateAt([''], 1));
    const width = textWidth(docAttrs(next.doc).page) * (96 / 72);
    const cell = next.doc.child(0).child(0).child(0);
    expect(cell.attrs.colwidth).toEqual([Math.floor(width / 3)]);
    expect(next.doc.child(0).attrs.style).toBe('TableGrid');

    const fitted = insert(stateAt([''], 1), { kind: 'contents' }).next.doc.child(0);
    expect(fitted.attrs.layout).toBe('autofit');
    expect(fitted.child(0).child(0).attrs.colwidth).toBeNull();

    const fixed = insert(stateAt([''], 1), { kind: 'fixed', width: 72 }).next.doc.child(0);
    expect(fixed.child(0).child(0).attrs.colwidth).toEqual([96]);
  });

  it('fits a table put in a cell to the cell', () => {
    const outer = insert(stateAt([''], 1)).next;
    // In the first cell of the outer table, whose columns are a third of the page each.
    const inCell = outer.apply(outer.tr.setSelection(TextSelection.create(outer.doc, 4)));
    const { next } = insert(inCell);
    const cell = next.doc.child(0).child(0).child(0);
    const inner = cell.child(0);
    expect(inner.type.name).toBe('table');
    const room = (cell.attrs.colwidth as number[])[0]! - 2 * 5.4 * (96 / 72);
    expect(inner.child(0).child(0).attrs.colwidth).toEqual([Math.floor(room / 3)]);
  });
});
