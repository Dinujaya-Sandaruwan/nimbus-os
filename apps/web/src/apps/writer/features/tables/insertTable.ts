import type { Node as PMNode } from 'prosemirror-model';
import { Selection, TextSelection, type Command, type EditorState } from 'prosemirror-state';

import { docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';
import { schema } from '../../shared/model/schema';
import { PX_PER_PT } from '../../shared/model/units';

/** The largest table Word's Insert Table makes. */
export const MAX_COLUMNS = 63;
export const MAX_ROWS = 32767;

/** Insert Table's AutoFit behavior. `width` is a fixed column width in points, or Auto. */
export type TableFit =
  { kind: 'fixed'; width: number | null } | { kind: 'contents' } | { kind: 'window' };

/** A cell's padding either side of its text, 5.4 pt each, in pixels. */
const CELL_PADDING = 2 * 5.4 * PX_PER_PT;

/**
 * The width a table inserted at the cursor can fill, in pixels: the text
 * width of the page, or the text width of the cell it goes in; null in a
 * cell whose columns fit their contents.
 */
function roomAt(state: EditorState): number | null {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.spec.tableRole !== 'cell') continue;
    const widths = node.attrs.colwidth as number[] | null;
    return widths ? widths.reduce((sum, width) => sum + width, 0) - CELL_PADDING : null;
  }
  return textWidth(docAttrs(state.doc).page) * PX_PER_PT;
}

/** The column width a table's fit gives, in the pixels prosemirror-tables keeps, or null to fit the contents. */
export function columnWidth(state: EditorState, columns: number, fit: TableFit): number | null {
  if (fit.kind === 'contents') return null;
  if (fit.kind === 'fixed' && fit.width) return Math.round(fit.width * PX_PER_PT);
  const room = roomAt(state);
  return room === null ? null : Math.max(1, Math.floor(room / columns));
}

/** A table in the Table Grid style, each cell holding an empty Normal paragraph. */
export function createTable(rows: number, columns: number, width: number | null): PMNode {
  const cell = () =>
    schema.nodes.table_cell.create(
      { colwidth: width ? [width] : null },
      schema.nodes.paragraph.create({ style: 'Normal' }),
    );
  const row = () => schema.nodes.table_row.create(null, Array.from({ length: columns }, cell));
  return schema.nodes.table.create(
    { layout: width ? 'fixed' : 'autofit' },
    Array.from({ length: rows }, row),
  );
}

/**
 * Puts a table at the cursor as Word does: before the paragraph when the
 * cursor starts it, after it when the cursor ends it, and between its two
 * halves otherwise. A paragraph always follows, so the table never ends
 * the document. The cursor goes to the first cell.
 */
export function insertTable(rows: number, columns: number, fit: TableFit): Command {
  return (state, dispatch) => {
    // Select All starts before the first paragraph; the table goes in its place.
    const $from = Selection.findFrom(state.selection.$from, 1, true)?.$from;
    if (!$from?.parent.isTextblock) return false;
    const container = $from.node($from.depth - 1);
    const index = $from.index($from.depth - 1);
    if (!container.canReplaceWith(index, index, schema.nodes.table)) return false;
    if (!dispatch) return true;

    const table = createTable(rows, columns, columnWidth(state, columns, fit));
    const tr = state.tr.deleteSelection();
    const $at = tr.selection.$from;
    let at: number;
    if ($at.parentOffset === 0) at = $at.before();
    else if ($at.parentOffset === $at.parent.content.size) at = $at.after();
    else {
      tr.split($at.pos);
      at = tr.doc.resolve(tr.mapping.map($at.pos)).before();
    }
    tr.insert(at, table);
    const after = at + table.nodeSize;
    const $after = tr.doc.resolve(after);
    if ($after.nodeAfter?.type !== schema.nodes.paragraph)
      tr.insert(after, schema.nodes.paragraph.create({ style: 'Normal' }));
    // Into the first cell's paragraph: past the table, row and cell openings.
    tr.setSelection(TextSelection.create(tr.doc, at + 4));
    dispatch(tr.scrollIntoView());
    return true;
  };
}

/** The Insert Table dialog's name in the store. */
export const INSERT_TABLE_DIALOG = 'insert-table';

export interface TableChoice {
  columns: number;
  rows: number;
  fit: TableFit;
}

/** Word's Insert Table starts at five columns by two rows, fixed at Auto. */
export const DEFAULT_TABLE: TableChoice = {
  columns: 5,
  rows: 2,
  fit: { kind: 'fixed', width: null },
};

/** What Remember dimensions for new tables keeps, while Writer runs. */
export const tableMemory = { choice: DEFAULT_TABLE, remember: false };

/** A spin box for a number of columns or rows. */
export const COUNT_FIELD = {
  format: (value: number) => String(value),
  parse: (text: string) => (/^\s*\d+\s*$/.test(text) ? Number(text) : null),
  step: 1,
  min: 1,
};
