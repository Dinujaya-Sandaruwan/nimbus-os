import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import {
  GO_TO_KINDS,
  currentTarget,
  goToNames,
  goToTarget,
  goToTargets,
  namedTargets,
  parseGoTo,
  pickTarget,
  type GoToWhat,
} from './goTo';

const { nodes, marks } = schema;
const para = (content: Parameters<typeof nodes.paragraph.create>[1], style = 'Normal') =>
  nodes.paragraph.create({ style }, content);

function state(at = 1) {
  const blank = createDocument({ locale: 'en-US' });
  const thread = (author: string) => ({
    id: author,
    author,
    initials: author[0],
    date: '',
    text: [],
    resolved: false,
    replies: [],
  });
  const doc = blank.type.create(
    { ...blank.attrs, comments: { a: thread('Ada'), b: thread('Bo') } },
    [
      para(schema.text('Title'), 'Heading1'),
      para([
        schema.text('see '),
        nodes.bookmark.create({ name: 'Here' }),
        nodes.field.create({ type: 'PAGE', result: '1' }),
        nodes.footnote.create({ kind: 'foot' }),
        nodes.footnote.create({ kind: 'end' }),
      ]),
      para([
        schema.text('noted', [marks.comment.create({ id: 'a' })]),
        schema.text(' again', [marks.comment.create({ id: 'a' })]),
        nodes.image.create({ src: 'x.png' }),
        schema.text('more', [marks.comment.create({ id: 'b' })]),
      ]),
      nodes.table.create(null, nodes.table_row.create(null, nodes.table_cell.createAndFill())),
      para(schema.text('Next'), 'Heading2'),
    ],
  );
  return EditorState.create({ doc, selection: TextSelection.create(doc, at) });
}

const count = (what: GoToWhat) => goToTargets(state(), what).length;

describe('goToTargets', () => {
  it('finds each kind in the document, in order', () => {
    expect(count('heading')).toBe(2);
    expect(count('bookmark')).toBe(1);
    expect(count('field')).toBe(1);
    expect(count('footnote')).toBe(1);
    expect(count('endnote')).toBe(1);
    expect(count('graphic')).toBe(1);
    expect(count('table')).toBe(1);
    expect(goToTargets(state(), 'comment').map((target) => target.name)).toEqual(['Ada', 'Bo']);
    // Outside Print Layout the document is one page.
    expect(count('page')).toBe(1);
    expect(goToTargets(state(), 'line', () => [1, 9]).length).toBe(2);
  });

  it('lists the names a named kind can go by, its "any" first', () => {
    const field = GO_TO_KINDS.find((kind) => kind.id === 'comment')!;
    const targets = goToTargets(state(), 'comment');
    expect(goToNames(field, targets)).toEqual(['Any reviewer', 'Ada', 'Bo']);
    expect(namedTargets(field, targets, 'bo')).toHaveLength(1);
    expect(namedTargets(field, targets, 'Any reviewer')).toHaveLength(2);
  });
});

describe('going to a target', () => {
  it('counts the target the cursor is in, or between', () => {
    const headings = goToTargets(state(), 'heading');
    expect(currentTarget(state(1), headings)).toBe(1);
    expect(currentTarget(state(3), headings)).toBe(1.5);
    expect(currentTarget(state(3), headings, true)).toBe(1);
    const end = state().doc.content.size - 1;
    expect(currentTarget(state(end), headings)).toBe(2.5);
  });

  it('reads numbers, and moves from the current target with + and -', () => {
    expect(parseGoTo('4')).toEqual({ relative: false, value: 4 });
    expect(parseGoTo(' -2 ')).toEqual({ relative: true, value: -2 });
    expect(parseGoTo('four')).toBeNull();
    expect(pickTarget(5, 2, '', 1)).toBe(2);
    expect(pickTarget(5, 1, '', -1)).toBe(-1);
    expect(pickTarget(5, 5, '', 1)).toBe(-1);
    expect(pickTarget(5, 2, '+2', 1)).toBe(3);
    expect(pickTarget(5, 2, '9', 1)).toBe(4);
    expect(pickTarget(5, 2, '-9', 1)).toBe(0);
    expect(pickTarget(0, 0, '1', 1)).toBe(-1);
    // Between the second and third, Previous is the second and Next the third.
    expect(pickTarget(5, 2.5, '', -1)).toBe(1);
    expect(pickTarget(5, 2.5, '', 1)).toBe(2);
    expect(pickTarget(5, 2.5, '+2', 1)).toBe(3);
    expect(pickTarget(5, 0.5, '', -1)).toBe(-1);
  });

  it('puts the cursor inside a table rather than before it', () => {
    const before = state();
    const [table] = goToTargets(before, 'table');
    let after = before;
    goToTarget(table!)(before, (tr) => (after = before.apply(tr)));
    expect(after.selection.$head.parent.type.name).toBe('paragraph');
    expect(after.selection.$head.node(-1).type.name).toBe('table_cell');
  });
});
