import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../shared/model/document';
import { addList, headingLevels } from '../../shared/model/numbering';
import { characterStyle } from '../../shared/model/runs';
import { schema } from '../../shared/model/schema';
import type { NumRef } from '../../shared/model/types';

import { applyStyle, currentStyle, shownStyles, usedStyles } from './apply';

const para = (text: string, attrs: Record<string, unknown> = {}) =>
  schema.nodes.paragraph.create({ style: 'Normal', ...attrs }, schema.text(text));

function stateOf(paragraphs: readonly PMNode[], from: number, to = from, doc?: PMNode) {
  const blank = doc ?? createDocument({ locale: 'en-US' });
  const built = blank.type.create(blank.attrs, paragraphs);
  return EditorState.create({ doc: built, selection: TextSelection.create(built, from, to) });
}

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

/** The character style over each character of a paragraph's text. */
const charStyles = (node: PMNode) => {
  const out: (string | undefined)[] = [];
  node.forEach((child) => {
    for (let i = 0; i < child.nodeSize; i++) out.push(characterStyle(child.marks));
  });
  return out;
};

describe('applyStyle', () => {
  it('restyles every selected paragraph, keeping its direct formatting', () => {
    // "One" is 1–4, "Two" 6–9.
    const state = stateOf([para('One', { props: { align: 'center' } }), para('Two')], 2, 7);
    const next = run(state, applyStyle('Heading1'));
    expect(next.doc.child(0).attrs).toMatchObject({
      style: 'Heading1',
      props: { align: 'center' },
    });
    expect(next.doc.child(1).attrs.style).toBe('Heading1');
    expect(currentStyle(next)).toBe('Heading1');
  });

  it('marks the word at the cursor with a character style', () => {
    // "plain words": the cursor sits inside "words" (7–12).
    const state = stateOf([para('plain words')], 9);
    const next = run(state, applyStyle('Strong'));
    const styles = charStyles(next.doc.child(0));
    expect(styles.slice(0, 6)).toEqual(Array(6).fill(undefined));
    expect(styles.slice(6)).toEqual(Array(5).fill('Strong'));
    expect(currentStyle(next)).toBe('Strong');
    expect(usedStyles(next.doc)).toEqual(new Set(['Normal', 'Strong']));
  });

  it('applies a linked style to part of a paragraph as its character half', () => {
    const state = stateOf([para('plain words')], 1, 6);
    const next = run(state, applyStyle('Heading1'));
    expect(next.doc.child(0).attrs.style).toBe('Normal');
    expect(charStyles(next.doc.child(0))[0]).toBe('Heading1Char');
  });

  it('applies a linked style to the whole paragraph with linked styles disabled', () => {
    const state = stateOf([para('plain words')], 1, 6);
    const next = run(state, applyStyle('Heading1', false));
    expect(next.doc.child(0).attrs.style).toBe('Heading1');
    expect(charStyles(next.doc.child(0))[0]).toBeUndefined();
  });

  it('shows the heading after each one used', () => {
    expect(shownStyles(new Set(['Normal', 'Heading2']))).toEqual(
      new Set(['Normal', 'Heading2', 'Heading3']),
    );
  });

  it('stores a character style at a cursor with no word under it', () => {
    const state = stateOf([para('word ')], 6);
    const next = run(state, applyStyle('Strong'));
    expect(characterStyle(next.storedMarks ?? [])).toBe('Strong');
  });

  it('joins the list bound to a heading, and leaves it for an unbound style', () => {
    const blank = createDocument({ locale: 'en-US' });
    const { numbering, numId } = addList(docAttrs(blank).numbering, headingLevels());
    const doc = blank.type.create({ ...blank.attrs, numbering });
    const heading = para('Title', { style: 'Heading1', num: { numId, level: 0 } });
    // "Title" is 1–6, "Body" 8–12.
    const state = stateOf([heading, para('Body')], 9, 9, doc);

    const joined = run(state, applyStyle('Heading2'));
    expect(joined.doc.child(1).attrs.num as NumRef).toEqual({ numId, level: 1 });

    const left = run(stateOf([heading, para('Body')], 2, 2, doc), applyStyle('Normal'));
    expect(left.doc.child(0).attrs.num).toBeNull();
  });

  it('refuses styles it does not know', () => {
    const state = stateOf([para('text')], 1);
    expect(applyStyle('NoSuchStyle')(state)).toBe(false);
  });
});
