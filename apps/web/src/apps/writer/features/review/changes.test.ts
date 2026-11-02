import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { acceptAllChanges, changesIn, goToChange, rejectAllChanges } from './changes';

const ins = schema.marks.insertion.create({ author: 'A' });
const del = schema.marks.deletion.create({ author: 'A' });
const para = (...content: PMNode[]) => schema.nodes.paragraph.create(null, content);
const text = (value: string, ...marks: (typeof ins)[]) => schema.text(value, marks);

const stateOf = (...paragraphs: PMNode[]) =>
  EditorState.create({
    doc: schema.nodes.doc.create(createDocument().attrs, paragraphs),
  });

const apply = (state: EditorState, command: Command) => {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
};

const lines = (state: EditorState) => {
  const out: string[] = [];
  state.doc.forEach((node) => out.push(node.textContent));
  return out;
};

describe('tracked changes', () => {
  const sample = () =>
    stateOf(
      para(text('keep '), text('added', ins), text(' and '), text('gone', del)),
      para(text('whole', del)),
      para(text('end')),
    );

  it('finds each run of changed text', () => {
    expect(changesIn(sample().doc)).toHaveLength(3);
    expect(changesIn(stateOf(para(text('plain'))).doc)).toHaveLength(0);
  });

  it('accepts: insertions stay plain, deletions go with their paragraphs', () => {
    const state = apply(sample(), acceptAllChanges);
    expect(lines(state)).toEqual(['keep added and ', 'end']);
    expect(changesIn(state.doc)).toHaveLength(0);
  });

  it('rejects: insertions go, deletions stay plain', () => {
    const state = apply(sample(), rejectAllChanges);
    expect(lines(state)).toEqual(['keep  and gone', 'whole', 'end']);
    expect(changesIn(state.doc)).toHaveLength(0);
  });

  it('does nothing without changes', () => {
    expect(acceptAllChanges(stateOf(para(text('x'))))).toBe(false);
  });

  it('steps through the changes and goes round', () => {
    const selected = (state: EditorState) =>
      state.doc.textBetween(state.selection.from, state.selection.to);
    let state = apply(sample(), goToChange(1));
    expect(selected(state)).toBe('added');
    state = apply(state, goToChange(1));
    expect(selected(state)).toBe('gone');
    state = apply(state, goToChange(1));
    expect(selected(state)).toBe('whole');
    state = apply(state, goToChange(1));
    expect(selected(state)).toBe('added');
    state = apply(state, goToChange(-1));
    expect(selected(state)).toBe('whole');
  });
});
