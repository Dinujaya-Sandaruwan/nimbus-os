import { DOMParser, DOMSerializer, Fragment } from 'prosemirror-model';
import { EditorState, NodeSelection, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { boxDeclarations, DEFAULT_BOX } from '../../shared/model/box';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { insertTextBox, selectTextBox, textBoxAt } from './textBox';

const { paragraph, text_box } = schema.nodes;

function stateWith(at: number, ...blocks: ReturnType<typeof paragraph.create>[]) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, blocks);
  return EditorState.create({ doc, selection: TextSelection.create(doc, at) });
}

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

describe('text boxes', () => {
  it('go in before the paragraph with the cursor, their placeholder selected', () => {
    const state = stateWith(
      8,
      paragraph.create(null, schema.text('First')),
      paragraph.create(null, schema.text('Second')),
    );
    const next = apply(state, insertTextBox('sidebar'));
    const box = next?.doc.child(1);
    expect(box?.type).toBe(text_box);
    expect(box?.attrs).toMatchObject({ name: 'Text Box 1', wrap: 'square', line: null });
    expect(box?.childCount).toBe(3);
    const { from, to } = next?.selection ?? { from: 0, to: 0 };
    expect(next?.doc.textBetween(from, to, '\n').split('\n')).toHaveLength(3);
    expect(next?.doc.textBetween(from, to)).toMatch(/^\[Sidebars.*typing\.\]$/);
    expect(next && textBoxAt(next)?.pos).toBe(7);
  });

  it('don’t go in a text box, and Escape selects the box', () => {
    const state = apply(stateWith(1, paragraph.create()), insertTextBox('simple'));
    expect(state && insertTextBox('quote')(state)).toBe(false);
    const selected = state && apply(state, selectTextBox);
    expect(selected?.selection).toBeInstanceOf(NodeSelection);
    expect(selected && selectTextBox(selected)).toBe(false);
  });

  it('float to the nearer side for square wrap, or sit over the text', () => {
    const box = { ...DEFAULT_BOX, width: 100, x: 300 };
    expect(boxDeclarations(box, 468).frame).toMatchObject({
      float: 'right',
      'margin-right': '68pt',
    });
    expect(boxDeclarations({ ...box, x: 20 }, 468).frame).toMatchObject({
      float: 'left',
      'margin-left': '20pt',
    });
    const behind = boxDeclarations({ ...box, wrap: 'behind', height: 50 }, 468).frame;
    expect(behind).toMatchObject({ position: 'absolute', 'z-index': '-1', height: '50pt' });
    expect(boxDeclarations({ ...box, fill: null, line: null }, null).body).toMatchObject({
      background: 'transparent',
      border: 'none',
    });
  });

  it('copy and paste with their size and place', () => {
    const box = text_box.create({ ...DEFAULT_BOX, width: 200, x: 12, wrap: 'front' }, [
      paragraph.create(null, schema.text('Inside')),
    ]);
    const dom = document.createElement('div');
    dom.append(DOMSerializer.fromSchema(schema).serializeFragment(Fragment.from(box)));
    const parsed = DOMParser.fromSchema(schema).parse(dom);
    expect(parsed.firstChild?.eq(box)).toBe(true);
  });
});
