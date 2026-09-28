import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, paragraph } from '../../shared/model/document';
import { plainText, schema } from '../../shared/model/schema';

import {
  guessType,
  sortTarget,
  sortText,
  textDate,
  textNumber,
  type SortKey,
  type SortOptions,
} from './sort';

const { nodes } = schema;

/** A paragraph whose fields are split by tabs. */
const fields = (...texts: string[]) =>
  nodes.paragraph.create(
    { style: 'Normal' },
    texts.flatMap((text, index) => [
      ...(index ? [nodes.tab.create()] : []),
      ...(text ? [schema.text(text)] : []),
    ]),
  );

const row = (...texts: string[]) =>
  nodes.table_row.create(
    null,
    texts.map((text) => nodes.table_cell.create(null, [paragraph(text)])),
  );

function state(blocks: PMNode[], from?: number, to?: number) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, blocks);
  const selection = from === undefined ? undefined : TextSelection.create(doc, from, to ?? from);
  return EditorState.create({ doc, selection });
}

const key = (patch: Partial<SortKey> = {}): SortKey => ({
  field: 0,
  type: 'text',
  descending: false,
  ...patch,
});

const options = (patch: Partial<SortOptions> = {}): SortOptions => ({
  keys: [key()],
  header: false,
  separator: '\t',
  caseSensitive: false,
  ...patch,
});

function sorted(start: EditorState, choice: SortOptions): string[] {
  let next = start;
  expect(sortText(choice)(start, (tr) => (next = start.apply(tr)))).toBe(true);
  return next.doc.content.content.map((block) =>
    block.type.name === 'table'
      ? block.content.content.map((cells) => plainText(cells).replaceAll('\n', '|')).join(' / ')
      : plainText(block),
  );
}

describe('sort', () => {
  it('reads numbers and dates out of text', () => {
    expect(textNumber('about 1,250.5 km')).toBe(1250.5);
    expect(textNumber('-3 degrees')).toBe(-3);
    expect(textNumber('none')).toBeNull();
    expect(textDate('2026-09-28')).toBe(Date.parse('2026-09-28'));
    expect(textDate('September 28, 2026')).not.toBeNull();
    expect(textDate('Monday')).toBeNull();
  });

  it('sorts every paragraph when nothing is selected, empty ones first', () => {
    const start = state(
      ['pear', '', 'Apple', 'banana'].map((text) => paragraph(text)),
      1,
    );
    expect(sorted(start, options())).toEqual(['', 'Apple', 'banana', 'pear']);
    expect(sorted(start, options({ keys: [key({ descending: true })] }))).toEqual([
      'pear',
      'banana',
      'Apple',
      '',
    ]);
  });

  it('sorts only the selected paragraphs, leaving one the drag just reaches', () => {
    // c | b | a | z: selecting from "c" to the start of "z" sorts the first three.
    const start = state(
      ['c', 'b', 'a', 'z', 'y'].map((text) => paragraph(text)),
      1,
      10,
    );
    expect(sortTarget(start)?.items).toHaveLength(3);
    expect(sorted(start, options())).toEqual(['a', 'b', 'c', 'z', 'y']);
  });

  it('puts lower case first when sorting case by case', () => {
    const start = state(
      ['b', 'A', 'a'].map((text) => paragraph(text)),
      1,
    );
    expect(sorted(start, options({ caseSensitive: true }))).toEqual(['a', 'A', 'b']);
  });

  it('sorts by numbers and dates, not their text', () => {
    const start = state(
      ['10 pens', '9 cups', 'no number', '100 pins'].map((t) => paragraph(t)),
      1,
    );
    const by = (type: SortKey['type']) => options({ keys: [key({ type })] });
    expect(sorted(start, by('text'))).toEqual(['10 pens', '100 pins', '9 cups', 'no number']);
    expect(sorted(start, by('number'))).toEqual(['no number', '9 cups', '10 pens', '100 pins']);
    const dates = state(
      ['March 3, 2024', 'January 9, 2025', '2023-12-01'].map((t) => paragraph(t)),
      1,
    );
    expect(sorted(dates, by('date'))).toEqual(['2023-12-01', 'March 3, 2024', 'January 9, 2025']);
  });

  it('sorts by fields, then by more fields, keeping a header row first', () => {
    const start = state(
      [fields('Name', 'Age'), fields('Kim', '30'), fields('Ann', '30'), fields('Bo', '4')],
      1,
    );
    const target = sortTarget(start);
    if (!target) throw new Error('no target');
    const choice = options({
      header: true,
      keys: [key({ field: 2, type: 'number', descending: true }), key({ field: 1 })],
    });
    expect(guessType(target, choice, 2)).toBe('number');
    expect(guessType(target, choice, 1)).toBe('text');
    expect(sorted(start, choice)).toEqual(['Name\tAge', 'Ann\t30', 'Kim\t30', 'Bo\t4']);
  });

  it('splits fields at commas or any character', () => {
    const start = state(
      ['b,2', 'a,3', 'c,1'].map((text) => paragraph(text)),
      1,
    );
    const choice = options({ separator: ',', keys: [key({ field: 2, type: 'number' })] });
    expect(sorted(start, choice)).toEqual(['c,1', 'b,2', 'a,3']);
  });

  it("sorts a table's rows by a column", () => {
    const table = nodes.table.create(null, [
      row('Fruit', 'Count'),
      row('pear', '2'),
      row('apple', '12'),
      row('fig', '7'),
    ]);
    const start = state([table, paragraph('after')], 4);
    expect(sortTarget(start)?.kind).toBe('rows');
    const choice = options({ header: true, keys: [key({ field: 2, type: 'number' })] });
    expect(sorted(start, choice)).toEqual(['Fruit|Count / pear|2 / fig|7 / apple|12', 'after']);
  });

  it("won't sort paragraphs mixed with a table", () => {
    const table = nodes.table.create(null, [row('x')]);
    const start = state([paragraph('b'), table, paragraph('a')], 1, 14);
    expect(sortTarget(start)).toBeNull();
    expect(sortText(options())(start)).toBe(false);
  });
});
