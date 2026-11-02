import { undoInputRule } from 'prosemirror-inputrules';
import { EditorState, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { afterEach, describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { autoCorrect } from './autoCorrect';

let view: EditorView | null = null;
afterEach(() => view?.destroy());

function viewOf(text = ''): EditorView {
  const blank = createDocument({ locale: 'en-US' });
  const paragraph = schema.nodes.paragraph.create(
    { style: 'Normal' },
    text ? schema.text(text) : undefined,
  );
  const doc = blank.type.create(blank.attrs, [paragraph]);
  const state = EditorState.create({
    doc,
    selection: TextSelection.atEnd(doc),
    plugins: autoCorrect(),
  });
  view = new EditorView(document.createElement('div'), { state });
  return view;
}

function type(target: EditorView, text: string) {
  for (const char of text) {
    const { from, to } = target.state.selection;
    const handled = target.someProp('handleTextInput', (handle) =>
      handle(target, from, to, char, () => target.state.tr.insertText(char, from, to)),
    );
    if (!handled) target.dispatch(target.state.tr.insertText(char, from, to));
  }
}

const typed = (text: string, start?: string) => {
  const target = viewOf(start);
  type(target, text);
  return target.state.doc.textContent;
};

describe('AutoCorrect as you type', () => {
  it('curls quotes and apostrophes', () => {
    expect(typed('She said "don\'t go" to me')).toBe('She said “don’t go” to me');
  });

  it('turns dashes, dots and symbols into what they stand for', () => {
    expect(typed('Well-known -- yes')).toBe('Well-known – yes');
    expect(typed('Wait--no')).toBe('Wait—no');
    expect(typed('And so...')).toBe('And so…');
    expect(typed('Acme (c) 2026 (tm)')).toBe('Acme © 2026 ™');
    expect(typed('Add 1/2 cup')).toBe('Add ½ cup');
  });

  it('capitalises the first word of a sentence', () => {
    expect(typed('hello there. how are you? fine')).toBe('Hello there. How are you? fine');
  });

  it("doesn't capitalise after an abbreviation or in a mixed-case name", () => {
    expect(typed('Use tools, e.g. hammers ')).toBe('Use tools, e.g. hammers ');
    expect(typed('Dr. smith ')).toBe('Dr. smith ');
    expect(typed('iPhone is ')).toBe('iPhone is ');
  });

  it('fixes common typos, the pronoun and doubled capitals, keeping capitals', () => {
    expect(typed('Teh cat adn dog, ')).toBe('The cat and dog, ');
    expect(typed("Then i think i'm ")).toBe('Then I think I’m ');
    expect(typed('THis ')).toBe('This ');
  });

  it('makes a web or e-mail address a link once it is finished', () => {
    const target = viewOf();
    type(target, 'See www.example.com now');
    const marks = target.state.doc.nodeAt(5)?.marks ?? [];
    expect(schema.marks.link.isInSet(marks)?.attrs.href).toBe('https://www.example.com');
    // In the Hyperlink style, or a link would look like any other text.
    expect(schema.marks.char_style.isInSet(marks)?.attrs.id).toBe('Hyperlink');
    // And what's typed after it isn't part of the link, or blue.
    expect(target.state.doc.nodeAt(21)?.marks).toEqual([]);
    expect(target.state.doc.textContent).toBe('See www.example.com now');
    expect(target.state.doc.nodeAt(21)?.marks).toEqual([]);

    const mail = viewOf();
    type(mail, 'Mail me@example.org ');
    expect(mail.state.doc.nodeAt(6)?.marks[0]?.attrs.href).toBe('mailto:me@example.org');
  });

  it('gives back what was typed on undoing the rule', () => {
    const target = viewOf('Acme ');
    type(target, '(c)');
    expect(target.state.doc.textContent).toBe('Acme ©');
    undoInputRule(target.state, target.dispatch);
    expect(target.state.doc.textContent).toBe('Acme (c)');
  });
});
