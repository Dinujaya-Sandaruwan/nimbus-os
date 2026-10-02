import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { applyByName, completeName, nameableStyles, styleNamed } from './applyStyles';

function stateOf(text: string) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create(
      { style: 'Normal', props: { align: 'center' } },
      schema.text(text, [schema.marks.bold.create()]),
    ),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, 2) });
}

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

describe('Apply Styles', () => {
  const { styles } = docAttrs(stateOf('x').doc);

  it('names every paragraph and character style, but not linked halves', () => {
    const ids = nameableStyles(styles).map((style) => style.id);
    expect(ids).toContain('Heading9');
    expect(ids).toContain('Strong');
    expect(ids).not.toContain('Heading1Char');
  });

  it('finds a style by its name in any case, and completes a name begun', () => {
    expect(styleNamed(styles, ' heading 2 ')?.id).toBe('Heading2');
    expect(styleNamed(styles, 'Heading')).toBeUndefined();
    expect(completeName(styles, 'sub')).toBe('Subtitle');
    expect(completeName(styles, 'zz')).toBeNull();
    expect(completeName(styles, '')).toBeNull();
  });

  it('applies a named style to the selection', () => {
    const next = run(stateOf('Some text'), applyByName('title'));
    expect(next.doc.firstChild?.attrs.style).toBe('Title');
  });

  it('makes a style of the selection’s formatting for a new name', () => {
    const next = run(stateOf('Some text'), applyByName('Shout'));
    const shout = docAttrs(next.doc).styles.byId.Shout;
    expect(shout?.custom).toBe(true);
    expect(shout?.para?.align).toBe('center');
    expect(shout?.run?.bold).toBe(true);
    expect(next.doc.firstChild?.attrs.style).toBe('Shout');
  });
});
