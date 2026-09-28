import { EditorState } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { outline } from './headings';
import { deleteSection, newHeading, selectSection, shiftHeading } from './outlineEdit';

function stateOf(paragraphs: [style: string, text: string][]) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(
    blank.attrs,
    paragraphs.map(([style, text]) =>
      schema.nodes.paragraph.create({ style }, text ? schema.text(text) : null),
    ),
  );
  return EditorState.create({ doc });
}

const start = stateOf([
  ['Heading1', 'One'],
  ['Normal', 'body'],
  ['Heading2', 'Sub'],
  ['Heading1', 'Two'],
]);

/** Runs a command and lists the paragraphs after it by style and text. */
function after(command: ReturnType<typeof deleteSection>) {
  let state = start;
  command(state, (tr) => (state = state.apply(tr)));
  const paragraphs: string[] = [];
  state.doc.forEach((node) => paragraphs.push(`${node.attrs.style as string}:${node.textContent}`));
  return { paragraphs, state };
}

describe('outline edits', () => {
  const items = outline(start.doc);

  it('promotes and demotes a heading with its subheadings, within Heading 1 to 9', () => {
    expect(shiftHeading(items, 0, -1)(start)).toBe(false);
    expect(after(shiftHeading(items, 0, 1)).paragraphs).toEqual([
      'Heading2:One',
      'Normal:body',
      'Heading3:Sub',
      'Heading1:Two',
    ]);
    expect(after(shiftHeading(items, 1, -1)).paragraphs[2]).toBe('Heading1:Sub');
  });

  it('puts new headings before, after and under one, with the cursor in them', () => {
    expect(after(newHeading(items, 0, 'before')).paragraphs[0]).toBe('Heading1:');
    const { paragraphs, state } = after(newHeading(items, 0, 'after'));
    expect(paragraphs[3]).toBe('Heading1:');
    expect(state.selection.$head.parent.attrs.style).toBe('Heading1');
    expect(state.selection.$head.index(0)).toBe(3);
    expect(after(newHeading(items, 0, 'sub')).paragraphs[2]).toBe('Heading2:');
  });

  it('selects and deletes a heading with its content', () => {
    const { state } = after(selectSection(items[0]!));
    expect(state.doc.textBetween(state.selection.from, state.selection.to, '|')).toBe(
      'One|body|Sub',
    );
    expect(after(deleteSection(items[0]!)).paragraphs).toEqual(['Heading1:Two']);
    const lone = stateOf([['Heading1', 'Only']]);
    const [only] = outline(lone.doc);
    let emptied = lone;
    deleteSection(only!)(emptied, (tr) => (emptied = emptied.apply(tr)));
    expect(emptied.doc.childCount).toBe(1);
    expect(emptied.doc.textContent).toBe('');
  });
});
