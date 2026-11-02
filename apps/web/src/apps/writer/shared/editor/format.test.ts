import { DOMParser, DOMSerializer, type Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../model/document';
import { schema } from '../model/schema';

import {
  clearCharacterFormatting,
  clearFormatting,
  selectionRun,
  setRun,
  toggleRun,
} from './format';

const { marks, nodes } = schema;

function stateOf(paragraphs: readonly PMNode[], from: number, to = from): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, paragraphs);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

const para = (style: string, ...content: PMNode[]) => nodes.paragraph.create({ style }, content);

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

const markNames = (state: EditorState, pos: number) =>
  (state.doc.nodeAt(pos)?.marks ?? []).map((mark) =>
    Object.keys(mark.attrs).length
      ? `${mark.type.name}:${JSON.stringify(mark.attrs)}`
      : mark.type.name,
  );

describe('run formatting', () => {
  it('bolds the selection and unbolds it when it is all bold', () => {
    const state = stateOf([para('Normal', schema.text('Hello world'))], 1, 6);
    const bold = run(state, toggleRun('bold', true));
    expect(markNames(bold, 1)).toEqual(['bold:{"value":true}']);
    expect(markNames(bold, 7)).toEqual([]);
    expect(selectionRun(bold).bold).toBe(true);
    const plain = run(bold, toggleRun('bold', true));
    expect(markNames(plain, 1)).toEqual([]);
  });

  it('bolds a partly bold selection rather than unbolding it', () => {
    const state = stateOf(
      [para('Normal', schema.text('Hel', [marks.bold.create()]), schema.text('lo'))],
      1,
      6,
    );
    expect(selectionRun(state).bold).toBeUndefined();
    const bold = run(state, toggleRun('bold', true));
    expect(bold.doc.firstChild?.childCount).toBe(1);
    expect(selectionRun(bold).bold).toBe(true);
  });

  it('turns off what a style turns on with a mark saying so', () => {
    // Heading 4 is italic.
    const state = stateOf([para('Heading4', schema.text('Title'))], 1, 6);
    expect(selectionRun(state).italic).toBe(true);
    const upright = run(state, toggleRun('italic', true));
    expect(markNames(upright, 1)).toEqual(['italic:{"value":false}']);
    // Turning it back on leaves nothing: the style already does it.
    const again = run(upright, toggleRun('italic', true));
    expect(markNames(again, 1)).toEqual([]);
  });

  it('reads the font and size from the styles, leaving out what differs', () => {
    const state = stateOf(
      [para('Normal', schema.text('ab'), schema.text('cd', [marks.size.create({ pt: 14 })]))],
      1,
      5,
    );
    const common = selectionRun(state);
    expect(common.font).toBe('+body');
    expect(common.size).toBeUndefined();
    expect(selectionRun(stateOf(state.doc.children, 2)).size).toBe(11);
  });

  it('sets the formatting typing will use at a cursor', () => {
    const state = stateOf([para('Normal', schema.text('Hello'))], 3);
    const next = run(state, setRun({ size: 20, color: 'FF0000' }));
    expect(next.storedMarks?.map((mark) => mark.type.name).sort()).toEqual(['color', 'size']);
    expect(selectionRun(next).size).toBe(20);
  });

  it('sets Automatic colour only where a style colours the text', () => {
    const heading = stateOf([para('Heading1', schema.text('Title'))], 1, 6);
    expect(markNames(run(heading, setRun({ color: 'auto' })), 1)).toEqual([
      'color:{"value":"auto"}',
    ]);
    const red = stateOf(
      [para('Normal', schema.text('Red', [marks.color.create({ value: '#ff0000' })]))],
      1,
      4,
    );
    expect(markNames(run(red, setRun({ color: 'auto' })), 1)).toEqual([]);
  });

  it('keeps strikethrough and double strikethrough apart', () => {
    const state = stateOf([para('Normal', schema.text('Hello'))], 1, 6);
    const struck = run(run(state, setRun({ strike: true })), setRun({ dstrike: true }));
    expect(markNames(struck, 1)).toEqual(['dstrike']);
  });

  it('changes the underline style and keeps its colour', () => {
    const state = stateOf(
      [para('Normal', schema.text('Hello', [marks.underline.create({ color: '#ff0000' })]))],
      1,
      6,
    );
    const double = run(state, setRun({ underline: 'double' }));
    expect(markNames(double, 1)).toEqual(['underline:{"style":"double","color":"#ff0000"}']);
  });

  it('boxes text in one border that its other formatting runs inside', () => {
    const box = { style: 'single', width: 0.5, color: 'auto', space: 0 } as const;
    const text = [schema.text('Hi '), schema.text('there', [marks.bold.create({ value: true })])];
    const boxed = run(stateOf([para('Normal', ...text)], 1, 9), setRun({ border: box }));
    expect(selectionRun(boxed).border).toEqual(box);
    // One span wraps the plain and bold text alike.
    const host = document.createElement('div');
    host.append(DOMSerializer.fromSchema(schema).serializeFragment(boxed.doc.content));
    expect(host.querySelectorAll('span[data-border]')).toHaveLength(1);
    expect(host.querySelector<HTMLElement>('span[data-border]')?.style.border).toMatch(
      /^0\.5pt solid/,
    );
    const parsed = DOMParser.fromSchema(schema).parse(host);
    expect(parsed.content.toJSON()).toEqual(boxed.doc.content.toJSON());
    const plain = run(boxed, setRun({ border: null }));
    expect(markNames(plain, 1)).toEqual([]);
  });

  it('formats the mark of an empty paragraph in the selection', () => {
    const state = stateOf([para('Normal', schema.text('A')), para('Normal')], 1, 4);
    const next = run(state, setRun({ size: 16 }));
    expect(next.doc.child(1).attrs.mark).toEqual({ size: 16 });
    expect(run(next, setRun({ size: 11 })).doc.child(1).attrs.mark).toBeNull();
  });

  it('clears formatting back to Normal but keeps links', () => {
    const link = marks.link.create({ href: 'https://example.com' });
    const state = stateOf(
      [para('Heading1', schema.text('Hello', [marks.bold.create(), link]))],
      1,
      6,
    );
    const cleared = run(state, clearFormatting);
    expect(cleared.doc.firstChild?.attrs.style).toBe('Normal');
    expect(markNames(cleared, 1)).toEqual([
      'link:{"href":"https://example.com","anchor":null,"title":null}',
    ]);
    const character = run(state, clearCharacterFormatting);
    expect(character.doc.firstChild?.attrs.style).toBe('Heading1');
    expect(markNames(character, 1)).toHaveLength(1);
  });
});
