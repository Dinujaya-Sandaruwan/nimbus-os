import { Fragment, type Node as PMNode, type NodeRange } from 'prosemirror-model';
import type { Command, EditorState } from 'prosemirror-state';
import { CellSelection, TableMap } from 'prosemirror-tables';

import { schema } from '../../shared/model/schema';

import { columnWidth, type TableFit } from './insertTable';

/** The Convert Text to Table dialog's name in the store. */
export const TEXT_TO_TABLE_DIALOG = 'text-to-table';

/** Where Separate text at splits: into a cell per paragraph, or at a character. */
export type TextSeparator = 'paragraphs' | 'tabs' | 'commas' | { other: string };

/** The paragraphs a selection covers, when it covers text and they're side by side. */
export function selectedParagraphs(state: EditorState): NodeRange | null {
  const { $from, $to, empty } = state.selection;
  if (empty) return null;
  const range = $from.blockRange($to);
  if (!range) return null;
  for (let index = range.startIndex; index < range.endIndex; index++) {
    if (range.parent.child(index).type !== schema.nodes.paragraph) return null;
  }
  return range;
}

function paragraphsOf(range: NodeRange): PMNode[] {
  const out: PMNode[] = [];
  for (let index = range.startIndex; index < range.endIndex; index++)
    out.push(range.parent.child(index));
  return out;
}

/** Word's guess at how selected text divides: at tabs, else commas, else by paragraph. */
export function guessSeparator(state: EditorState): TextSeparator {
  const range = selectedParagraphs(state);
  if (!range) return 'paragraphs';
  const paragraphs = paragraphsOf(range);
  // Tabs are tab nodes, or tab characters in text pasted from elsewhere.
  const hasTab = (paragraph: PMNode) =>
    paragraph.content.content.some(
      (node) => node.type === schema.nodes.tab || !!node.text?.includes('\t'),
    );
  if (paragraphs.some(hasTab)) return 'tabs';
  return paragraphs.some((paragraph) => paragraph.textContent.includes(','))
    ? 'commas'
    : 'paragraphs';
}

/** A paragraph's content cut at each separator, one fragment per field. */
function fields(paragraph: PMNode, separator: Exclude<TextSeparator, 'paragraphs'>): Fragment[] {
  const char = separator === 'commas' ? ',' : separator === 'tabs' ? '\t' : separator.other;
  const out: PMNode[][] = [[]];
  const current = () => out[out.length - 1] ?? [];
  paragraph.content.forEach((node) => {
    if (separator === 'tabs' && node.type === schema.nodes.tab) out.push([]);
    else if (char && node.isText && node.text?.includes(char)) {
      node.text.split(char).forEach((piece, at) => {
        if (at) out.push([]);
        if (piece) current().push(schema.text(piece, node.marks));
      });
    } else current().push(node);
  });
  return out.map((nodes) => Fragment.from(nodes));
}

/** The rows the text makes: its fields, `columns` to a row. */
export function tableRows(
  paragraphs: readonly PMNode[],
  separator: TextSeparator,
  columns: number,
): PMNode[][] {
  const cellsOf = (paragraph: PMNode): PMNode[] =>
    separator === 'paragraphs'
      ? [paragraph]
      : fields(paragraph, separator).map((content) =>
          paragraph.type.create(paragraph.attrs, content),
        );
  const rows: PMNode[][] = [];
  const chunk = (cells: PMNode[]) => {
    for (let at = 0; at < cells.length; at += columns) rows.push(cells.slice(at, at + columns));
  };
  if (separator === 'paragraphs') chunk(paragraphs.flatMap(cellsOf));
  else for (const paragraph of paragraphs) chunk(cellsOf(paragraph));
  return rows;
}

/** How many columns the text divides into, the dialog's starting count. */
export function countColumns(state: EditorState, separator: TextSeparator): number {
  const range = selectedParagraphs(state);
  if (!range || separator === 'paragraphs') return 1;
  return Math.max(
    1,
    ...paragraphsOf(range).map((paragraph) => fields(paragraph, separator).length),
  );
}

/** How many rows the text makes at `columns` columns. */
export function countRows(state: EditorState, separator: TextSeparator, columns: number): number {
  const range = selectedParagraphs(state);
  return range ? tableRows(paragraphsOf(range), separator, columns).length : 0;
}

/**
 * Insert ▸ Table ▸ Convert Text to Table: the selected paragraphs become
 * a Table Grid table, each keeping its formatting in its cells, and the
 * new table is selected.
 */
export function textToTable(separator: TextSeparator, columns: number, fit: TableFit): Command {
  return (state, dispatch) => {
    const range = selectedParagraphs(state);
    if (!range) return false;
    if (!dispatch) return true;
    const width = columnWidth(state, columns, fit);
    const rows = tableRows(paragraphsOf(range), separator, columns).map((cells) => {
      const filled = [...cells];
      while (filled.length < columns)
        filled.push(schema.nodes.paragraph.create(cells[0]?.attrs ?? { style: 'Normal' }));
      return schema.nodes.table_row.create(
        null,
        filled.map((paragraph) =>
          schema.nodes.table_cell.create({ colwidth: width ? [width] : null }, paragraph),
        ),
      );
    });
    const table = schema.nodes.table.create({ layout: width ? 'fixed' : 'autofit' }, rows);
    const tr = state.tr.replaceWith(range.start, range.end, table);
    const after = range.start + table.nodeSize;
    if (tr.doc.resolve(after).nodeAfter?.type !== schema.nodes.paragraph)
      tr.insert(after, schema.nodes.paragraph.create({ style: 'Normal' }));
    // Cells are placed from the start of the table's content.
    const cells = TableMap.get(table).map;
    const inside = range.start + 1;
    tr.setSelection(
      CellSelection.create(tr.doc, inside + (cells[0] ?? 0), inside + (cells.at(-1) ?? 0)),
    );
    dispatch(tr.scrollIntoView());
    return true;
  };
}
