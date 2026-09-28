import { EditorState, TextSelection } from 'prosemirror-state';
import { CellSelection } from 'prosemirror-tables';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import {
  countColumns,
  countRows,
  guessSeparator,
  textToTable,
  type TextSeparator,
} from './textToTable';

const WINDOW = { kind: 'window' } as const;

/** Paragraphs from lines, `|` standing for a tab; the whole text selected. */
function stateOf(lines: string[], select = true) {
  const blank = createDocument({ locale: 'en-US' });
  const paragraphs = lines.map((line) =>
    schema.nodes.paragraph.create(
      { style: 'Normal' },
      line
        .split('|')
        .flatMap((text, at) => [
          ...(at ? [schema.nodes.tab.create()] : []),
          ...(text ? [schema.text(text)] : []),
        ]),
    ),
  );
  const doc = blank.type.create(blank.attrs, [...paragraphs, schema.nodes.paragraph.create()]);
  const end = doc.content.size - 2 - 1;
  return EditorState.create({
    doc,
    selection: select ? TextSelection.create(doc, 1, end) : TextSelection.create(doc, 1),
  });
}

function convert(state: EditorState, separator: TextSeparator, columns: number) {
  let next = state;
  textToTable(separator, columns, WINDOW)(state, (tr) => (next = state.apply(tr)));
  const table = next.doc.child(0);
  const rows: string[][] = [];
  table.forEach((row) => {
    const cells: string[] = [];
    row.forEach((cell) => cells.push(cell.textContent));
    rows.push(cells);
  });
  return { next, rows };
}

describe('textToTable', () => {
  it('splits each paragraph at its tabs into a row', () => {
    const state = stateOf(['a|b|c', 'd|e']);
    expect(guessSeparator(state)).toBe('tabs');
    expect(countColumns(state, 'tabs')).toBe(3);
    const { next, rows } = convert(state, 'tabs', 3);
    expect(rows).toEqual([
      ['a', 'b', 'c'],
      ['d', 'e', ''],
    ]);
    expect(next.selection).toBeInstanceOf(CellSelection);
    expect(next.doc.lastChild?.type.name).toBe('paragraph');
  });

  it('takes tab characters in text for tabs', () => {
    const blank = createDocument({ locale: 'en-US' });
    const doc = blank.type.create(blank.attrs, [
      schema.nodes.paragraph.create({ style: 'Normal' }, schema.text('a\tb')),
      schema.nodes.paragraph.create(),
    ]);
    const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1, 4) });
    expect(guessSeparator(state)).toBe('tabs');
    expect(convert(state, 'tabs', 2).rows).toEqual([['a', 'b']]);
  });

  it('splits at commas or another character, wrapping fields past the columns', () => {
    const state = stateOf(['one,two,three']);
    expect(guessSeparator(state)).toBe('commas');
    expect(countRows(state, 'commas', 2)).toBe(2);
    expect(convert(state, 'commas', 2).rows).toEqual([
      ['one', 'two'],
      ['three', ''],
    ]);
    expect(convert(stateOf(['x-y']), { other: '-' }, 2).rows).toEqual([['x', 'y']]);
  });

  it('puts a paragraph in each cell, filling across the columns', () => {
    const state = stateOf(['a', 'b', 'c']);
    expect(guessSeparator(state)).toBe('paragraphs');
    expect(convert(state, 'paragraphs', 2).rows).toEqual([
      ['a', 'b'],
      ['c', ''],
    ]);
  });

  it('needs a selection', () => {
    expect(textToTable('tabs', 2, WINDOW)(stateOf(['a|b'], false))).toBe(false);
  });
});
