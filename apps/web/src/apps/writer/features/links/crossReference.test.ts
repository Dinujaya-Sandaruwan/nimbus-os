import type { Command } from 'prosemirror-state';
import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { insertCrossReference, type CrossReference } from './crossReference';

/** "See |" then a heading, then a paragraph holding the bookmark "Spot". */
function stateAt(from: number) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style: 'Normal' }, schema.text('See ')),
    schema.nodes.paragraph.create({ style: 'Heading1' }, schema.text('Results')),
    schema.nodes.paragraph.create({ style: 'Normal' }, [
      schema.text('x'),
      schema.nodes.bookmark.create({ name: 'Spot' }),
    ]),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from) });
}

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

const ref = (patch: Partial<CrossReference>): CrossReference => ({
  target: { kind: 'heading', pos: 6 },
  shows: 'text',
  hyperlink: true,
  aboveBelow: false,
  ...patch,
});

describe('insertCrossReference', () => {
  it('puts a linked REF field to a heading, bookmarking it _Ref', () => {
    const next = apply(stateAt(5), insertCrossReference(ref({})));
    const field = next?.doc.child(0).lastChild;
    const bookmark = next?.doc.child(1).firstChild;
    const name = String(bookmark?.attrs.name);
    expect(name).toMatch(/^_Ref\d{9}$/);
    expect(field?.type).toBe(schema.nodes.field);
    expect(field?.attrs).toEqual({ type: 'REF', instr: `REF ${name} \\h`, result: 'Results' });
    expect(schema.marks.link.isInSet(field?.marks ?? [])?.attrs.anchor).toBe(name);
    expect(next?.selection.from).toBe(6);
  });

  it('shows above or below, and the page, without a link when asked', () => {
    const below = apply(
      stateAt(5),
      insertCrossReference(ref({ shows: 'position', hyperlink: false })),
    );
    const field = below?.doc.child(0).lastChild;
    expect(field?.attrs.result).toBe('below');
    expect(field?.marks).toEqual([]);

    const above = apply(
      stateAt(17),
      insertCrossReference(
        ref({ target: { kind: 'heading', pos: 6 }, shows: 'page', aboveBelow: true }),
      ),
    );
    expect(above?.doc.child(2).child(1).attrs).toMatchObject({ type: 'PAGEREF', result: 'above' });
  });

  it('refers to a bookmark by its name and page', () => {
    const next = apply(
      stateAt(5),
      insertCrossReference(ref({ target: { kind: 'bookmark', name: 'Spot' }, shows: 'page' })),
    );
    expect(next?.doc.child(0).lastChild?.attrs).toEqual({
      type: 'PAGEREF',
      instr: 'PAGEREF Spot \\h',
      result: '1',
    });
    expect(
      apply(stateAt(5), insertCrossReference(ref({ target: { kind: 'bookmark', name: 'Gone' } }))),
    ).toBeNull();
  });
});
