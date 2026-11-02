import { EditorState, type Command } from 'prosemirror-state';
import { CellSelection, selectedRect } from 'prosemirror-tables';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { Border, TableBorders } from '../../shared/model/types';

import { createTable } from './insertTable';
import {
  alignCells,
  applyBorders,
  distributeColumns,
  repeatsHeader,
  selectPart,
  setCells,
  setColumnWidth,
  setRowHeight,
  splitTable,
  tableAt,
  tableToText,
  toggleHeaderRows,
} from './tableCommands';
import { applyTableStyle, tableStyleById } from './tableStyles';

const PEN: Border = { style: 'single', width: 1, color: '#ff0000', space: 0 };

function stateWith(rows: number, columns: number, width: number | null = 100): EditorState {
  const doc = createDocument();
  const table = createTable(rows, columns, width);
  const made = doc.type.create(doc.attrs, [
    table,
    schema.nodes.paragraph.create({ style: 'Normal' }),
  ]);
  return EditorState.create({ schema, doc: made });
}

/** The selection as cells from one corner to another, by row and column. */
function select(state: EditorState, from: [number, number], to = from): EditorState {
  const $cell = (row: number, column: number) => {
    let pos = 1;
    const table = state.doc.child(0);
    for (let r = 0; r < row; r += 1) pos += table.child(r).nodeSize;
    pos += 1;
    for (let c = 0; c < column; c += 1) pos += table.child(row).child(c).nodeSize;
    return state.doc.resolve(pos);
  };
  return state.apply(
    state.tr.setSelection(new CellSelection($cell(...from), $cell(...to))),
  );
}

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  expect(command(state, (tr) => (next = state.apply(tr)))).toBe(true);
  return next;
}

const cell = (state: EditorState, row: number, column: number) =>
  state.doc.child(0).child(row).child(column);
const sides = (state: EditorState, row: number, column: number) =>
  cell(state, row, column).attrs.borders as TableBorders | null;

describe('table commands', () => {
  it('shades only the cells selected', () => {
    const next = run(select(stateWith(2, 2), [0, 0], [0, 1]), setCells({ background: '#00ff00' }));
    expect(cell(next, 0, 1).attrs.background).toBe('#00ff00');
    expect(cell(next, 1, 0).attrs.background).toBeNull();
  });

  it('draws all borders on the selection and shares the edge with its neighbour', () => {
    const next = run(select(stateWith(2, 2), [0, 0]), applyBorders('all', PEN));
    expect(sides(next, 0, 0)).toEqual({ top: PEN, bottom: PEN, left: PEN, right: PEN });
    expect(sides(next, 1, 0)).toEqual({ top: PEN });
    expect(sides(next, 0, 1)).toEqual({ left: PEN });
    expect(sides(next, 1, 1)).toBeNull();
  });

  it('draws outside borders round the selection only', () => {
    const next = run(select(stateWith(2, 2), [0, 0], [1, 1]), applyBorders('outside', PEN));
    expect(sides(next, 0, 0)).toEqual({ top: PEN, left: PEN });
    expect(sides(next, 1, 1)).toEqual({ bottom: PEN, right: PEN });
  });

  it('draws inside borders between the selected cells only', () => {
    const next = run(select(stateWith(2, 2), [0, 0], [1, 1]), applyBorders('inside', PEN));
    expect(sides(next, 0, 0)).toEqual({ bottom: PEN, right: PEN });
    expect(sides(next, 1, 1)).toEqual({ top: PEN, left: PEN });
  });

  it('clears borders with explicit no-line sides, so a style does not show through', () => {
    const next = run(select(stateWith(1, 1), [0, 0]), applyBorders('none', PEN));
    expect(sides(next, 0, 0)?.top?.style).toBe('none');
  });

  it('marks rows up to the selected one as repeating, and turns them off together', () => {
    const on = run(select(stateWith(3, 1), [1, 0]), toggleHeaderRows());
    expect(on.doc.child(0).child(0).attrs.header).toBe(true);
    expect(on.doc.child(0).child(1).attrs.header).toBe(true);
    expect(on.doc.child(0).child(2).attrs.header).toBe(false);
    expect(repeatsHeader(on)).toBe(true);
    const off = run(on, toggleHeaderRows());
    expect(off.doc.child(0).child(0).attrs.header).toBe(false);
  });

  it('sets row height and column width in the units the model keeps', () => {
    const tall = run(select(stateWith(2, 2), [1, 0]), setRowHeight(36));
    expect(tall.doc.child(0).child(1).attrs.height).toBe(36);
    expect(tall.doc.child(0).child(0).attrs.height).toBeNull();
    const wide = run(select(stateWith(2, 2), [0, 1]), setColumnWidth(150));
    expect(cell(wide, 1, 1).attrs.colwidth).toEqual([200]);
    expect(cell(wide, 1, 0).attrs.colwidth).toEqual([100]);
  });

  it('evens out columns while keeping the table as wide', () => {
    const uneven = run(select(stateWith(1, 2), [0, 0]), setColumnWidth(150));
    const even = run(uneven, distributeColumns());
    expect(cell(even, 0, 0).attrs.colwidth).toEqual([150]);
    expect(cell(even, 0, 1).attrs.colwidth).toEqual([150]);
  });

  it('aligns the cell and the paragraphs in it together', () => {
    const next = run(select(stateWith(1, 2), [0, 1]), alignCells('center', 'right'));
    const target = cell(next, 0, 1);
    expect(target.attrs.valign).toBe('center');
    expect((target.child(0).attrs.props as { align?: string }).align).toBe('right');
    expect((cell(next, 0, 0).child(0).attrs.props as { align?: string }).align).toBeUndefined();
  });

  it('selects the whole of a part', () => {
    const row = run(select(stateWith(2, 2), [1, 1]), selectPart('row'));
    const rect = selectedRect(row);
    expect([rect.left, rect.right, rect.top, rect.bottom]).toEqual([0, 2, 1, 2]);
    const table = run(select(stateWith(2, 2), [1, 1]), selectPart('table'));
    const all = selectedRect(table);
    expect([all.left, all.right, all.top, all.bottom]).toEqual([0, 2, 0, 2]);
  });

  it('splits a table in two with a paragraph between', () => {
    const next = run(select(stateWith(3, 1), [1, 0]), splitTable());
    expect(next.doc.child(0).childCount).toBe(1);
    expect(next.doc.child(1).type.name).toBe('paragraph');
    expect(next.doc.child(2).childCount).toBe(2);
    expect(splitTable()(select(stateWith(3, 1), [0, 0]))).toBe(false);
  });

  it('turns a table back into paragraphs', () => {
    const state = select(stateWith(1, 2), [0, 0]);
    const filled = state.apply(
      state.tr.insertText('b', cellText(state, 0, 1)).insertText('a', cellText(state, 0, 0)),
    );
    const next = run(select(filled, [0, 0]), tableToText('\t'));
    expect(next.doc.child(0).textContent).toBe('a\tb');
    expect(tableAt(next)).toBeNull();
  });

  it('adds a table style to the document when first used, and only then', () => {
    const def = tableStyleById('GridTable4-Accent1');
    if (!def) throw new Error('missing');
    const state = select(stateWith(1, 1), [0, 0]);
    expect(docAttrs(state.doc).styles.byId[def.id]).toBeUndefined();
    const next = run(state, applyTableStyle(def));
    expect(next.doc.child(0).attrs.style).toBe(def.id);
    expect(docAttrs(next.doc).styles.byId[def.id]).toEqual(def);
  });
});

/** Where a cell's text starts, before any of it was typed. */
function cellText(state: EditorState, row: number, column: number): number {
  let pos = 1;
  const table = state.doc.child(0);
  for (let r = 0; r < row; r += 1) pos += table.child(r).nodeSize;
  pos += 1;
  for (let c = 0; c < column; c += 1) pos += table.child(row).child(c).nodeSize;
  return pos + 2;
}
