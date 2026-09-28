import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { MultiSelection } from '../../shared/editor/multiSelection';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { clearInstances, instancesLabel, selectInstances, styleInstances } from './instances';

const emphasis = schema.marks.char_style.create({ id: 'Emphasis' });
const heading = schema.marks.char_style.create({ id: 'Heading1Char' });

function start() {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style: 'Heading1' }, schema.text('One')),
    schema.nodes.paragraph.create({ style: 'Normal' }, [
      schema.text('a '),
      schema.text('stress', [emphasis]),
      schema.text(' and '),
      schema.text('look', [heading]),
    ]),
    schema.nodes.paragraph.create({ style: 'Heading1' }),
    schema.nodes.paragraph.create({ style: 'Heading1' }, schema.text('Two')),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, 1) });
}

const texts = (state: EditorState, id: string) =>
  styleInstances(state.doc, id).map(({ from, to }) => state.doc.textBetween(from, to));

describe('style instances', () => {
  it('finds paragraphs, character runs, and both for a linked style', () => {
    const state = start();
    expect(texts(state, 'Emphasis')).toEqual(['stress']);
    expect(texts(state, 'Heading1')).toEqual(['One', 'look', 'Two']);
    expect(texts(state, 'Title')).toEqual([]);
    expect(instancesLabel(3, 'Select All')).toBe('Select All 3 Instance(s)');
    expect(instancesLabel(0, 'Select All')).toBe('Select All: Not Currently Used');
  });

  it('selects them all at once, and clears them', () => {
    let state = start();
    selectInstances('Heading1')(state, (tr) => (state = state.apply(tr)));
    expect(state.selection).toBeInstanceOf(MultiSelection);
    expect(state.selection.ranges).toHaveLength(3);
    clearInstances('Heading1')(state, (tr) => (state = state.apply(tr)));
    expect(texts(state, 'Heading1')).toEqual([]);
    expect(texts(state, 'Emphasis')).toEqual(['stress']);
    expect(state.doc.child(0).attrs.style).toBe('Normal');
  });
});
