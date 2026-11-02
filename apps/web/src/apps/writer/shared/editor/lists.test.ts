import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../model/document';
import { bulletLevels, headingLevels, numberLevels } from '../model/numbering';
import { schema } from '../model/schema';
import type { NumRef, ParaProps } from '../model/types';

import { splitParagraph } from './base';
import {
  applyList,
  applyStyleList,
  removeList,
  selectionList,
  setListLevel,
  stepListLevel,
  toggleList,
} from './lists';

function stateOf(paragraphs: readonly PMNode[], from: number, to = from): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, paragraphs);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

const para = (text: string, props: ParaProps = {}) =>
  schema.nodes.paragraph.create({ props }, schema.text(text));

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

const num = (state: EditorState, index: number) =>
  state.doc.child(index).attrs.num as NumRef | null;

// "one" is 1–4, "two" 6–9, "three" 11–16.
const three = () => [para('one'), para('two'), para('three')];

describe('lists', () => {
  it('puts the selected paragraphs in a new list, dropping their own indents', () => {
    const state = stateOf([para('one', { indentLeft: 72, align: 'center' }), ...three()], 2, 7);
    const listed = run(state, applyList(bulletLevels()));
    expect(num(listed, 0)).toEqual({ numId: '1', level: 0 });
    expect(num(listed, 1)).toEqual({ numId: '1', level: 0 });
    expect(num(listed, 2)).toBeNull();
    expect(listed.doc.child(0).attrs.props).toEqual({ align: 'center' });
    expect(listed.doc.child(0).attrs.style).toBe('ListParagraph');
    expect(listed.doc.child(2).attrs.style).toBe('Normal');
    expect(selectionList(listed)).toMatchObject({ numId: '1', level: 0 });
    expect(Object.keys(docAttrs(listed.doc).numbering.nums)).toEqual(['1']);
  });

  it('carries on the list just before when it looks the same', () => {
    const bulleted = run(stateOf(three(), 2), applyList(bulletLevels()));
    const next = run(
      bulleted.apply(bulleted.tr.setSelection(TextSelection.create(bulleted.doc, 7))),
      applyList(bulletLevels()),
    );
    expect(num(next, 1)).toEqual({ numId: '1', level: 0 });
    const numbered = run(
      bulleted.apply(bulleted.tr.setSelection(TextSelection.create(bulleted.doc, 7))),
      applyList(numberLevels()),
    );
    expect(num(numbered, 1)).toEqual({ numId: '2', level: 0 });
  });

  it('restyles the list the selection is in at its levels', () => {
    const listed = run(stateOf(three(), 2, 12), applyList(bulletLevels()));
    const deeper = run(
      listed.apply(listed.tr.setSelection(TextSelection.create(listed.doc, 7))),
      setListLevel(1),
    );
    const numbered = run(
      deeper.apply(deeper.tr.setSelection(TextSelection.create(deeper.doc, 2))),
      applyList(numberLevels()),
    );
    const { levels } = selectionList(numbered)!;
    expect(levels[0]?.format).toBe('decimal');
    expect(levels[1]?.format).toBe('bullet');
    expect(Object.keys(docAttrs(numbered.doc).numbering.abstracts)).toEqual(['1']);
    const every = run(
      deeper.apply(deeper.tr.setSelection(TextSelection.create(deeper.doc, 2))),
      applyList(numberLevels(), true),
    );
    expect(selectionList(every)?.levels[1]?.format).toBe('lowerLetter');
  });

  it('toggles a list of the same kind off and switches the other kind', () => {
    const bulleted = run(stateOf(three(), 2), toggleList(bulletLevels()));
    expect(num(bulleted, 0)).not.toBeNull();
    expect(num(run(bulleted, toggleList(bulletLevels([['❖']]))), 0)).toBeNull();
    const numbered = run(bulleted, toggleList(numberLevels()));
    expect(selectionList(numbered)?.levels[0]?.format).toBe('decimal');
    const removed = run(numbered, removeList);
    expect(num(removed, 0)).toBeNull();
    expect(removed.doc.child(0).attrs.style).toBe('Normal');
  });

  it('moves list paragraphs between levels, and not paragraphs outside lists', () => {
    const listed = run(stateOf(three(), 2, 7), applyList(numberLevels()));
    const deeper = run(listed, stepListLevel(1));
    expect(num(deeper, 0)?.level).toBe(1);
    expect(num(run(deeper, stepListLevel(-5)), 1)?.level).toBe(0);
    expect(num(run(deeper, setListLevel(20)), 0)?.level).toBe(8);
    const mixed = deeper.apply(deeper.tr.setSelection(TextSelection.create(deeper.doc, 2, 12)));
    expect(stepListLevel(1)(mixed)).toBe(false);
    expect(selectionList(mixed)).toBeNull();
  });
});

describe('style lists', () => {
  const styled = (text: string, style: string) =>
    schema.nodes.paragraph.create({ style }, schema.text(text));

  it('numbers every heading, and the selection as a heading', () => {
    // "Intro" is 1–6, "body" 8–12, "Part" 14–18, "new" 20–23.
    const state = stateOf(
      [styled('Intro', 'Heading1'), para('body'), styled('Part', 'Heading2'), para('new')],
      21,
    );
    const listed = run(state, applyStyleList(headingLevels()));
    expect(num(listed, 0)).toEqual({ numId: '1', level: 0 });
    expect(num(listed, 1)).toBeNull();
    expect(num(listed, 2)).toEqual({ numId: '1', level: 1 });
    expect(num(listed, 3)).toEqual({ numId: '1', level: 0 });
    expect(listed.doc.child(3).attrs.style).toBe('Heading1');

    const at = (pos: number) =>
      listed.apply(listed.tr.setSelection(TextSelection.create(listed.doc, pos)));
    const after = run(at(6), splitParagraph);
    expect(after.doc.child(1).attrs.style).toBe('Normal');
    expect(num(after, 1)).toBeNull();
    expect(num(run(at(3), splitParagraph), 1)).toEqual({ numId: '1', level: 0 });
  });
});
