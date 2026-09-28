import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { applyList } from '../../shared/editor/lists';
import { createDocument } from '../../shared/model/document';
import { bulletLevels, numberLevels } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';

import { listMarkers } from './listMarkers';
import {
  continueNumbering,
  itemAfter,
  numberedItem,
  restartNumbering,
  setNumberingValue,
  valueCommand,
} from './renumber';

const para = (text: string) => schema.nodes.paragraph.create(null, schema.text(text));

// Paragraph n (from 0) starts at 4n and its text at 4n + 1: "p0" is 1–3.
const at = (n: number) => 4 * n + 1;

function run(state: EditorState, command: Command, cursor?: number): EditorState {
  const from =
    cursor === undefined
      ? state
      : state.apply(state.tr.setSelection(TextSelection.create(state.doc, cursor)));
  let next = from;
  command(from, (tr) => (next = from.apply(tr)));
  return next;
}

/** Five numbered paragraphs, p0 to p4, in one list. */
function numbered(count = 5): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const paragraphs = Array.from({ length: count }, (_, n) => para(`p${n}`));
  const doc = blank.type.create(blank.attrs, paragraphs);
  const state = EditorState.create({
    doc,
    selection: TextSelection.create(doc, 1, at(count - 1)),
  });
  return run(state, applyList(numberLevels()));
}

const markers = (state: EditorState) => listMarkers(state.doc).map((marker) => marker.text);

describe('renumbering', () => {
  it('finds the numbered item the cursor is in', () => {
    const state = run(numbered(), () => true, at(2));
    expect(numberedItem(state)).toMatchObject({ pos: 8, value: 3, text: '3.', first: false });
    expect(numberedItem(run(state, () => true, at(0)))?.first).toBe(true);
    const bullets = run(numbered(1), applyList(bulletLevels()), at(0));
    expect(numberedItem(bullets)).toBeNull();
  });

  it('restarts a list at an item, carrying the rest along', () => {
    const restarted = run(numbered(), restartNumbering(), at(2));
    expect(markers(restarted)).toEqual(['1.', '2.', '1.', '2.', '3.']);
    expect(numberedItem(run(restarted, () => true, at(2)))?.first).toBe(true);
  });

  it('continues a restarted list from the list before it', () => {
    const restarted = run(numbered(), restartNumbering(), at(2));
    expect(continueNumbering(run(restarted, () => true, at(3)))).toBe(false);
    const continued = run(restarted, continueNumbering, at(2));
    expect(markers(continued)).toEqual(['1.', '2.', '3.', '4.', '5.']);
    expect(continueNumbering(run(numbered(), () => true, at(0)))).toBe(false);
  });

  it('sets the value an item numbers from, as a new list or carrying on', () => {
    expect(markers(run(numbered(), setNumberingValue(7, 'new'), at(0)))).toEqual([
      '7.',
      '8.',
      '9.',
      '10.',
      '11.',
    ]);
    const advanced = run(numbered(), setNumberingValue(10, 'continue'), at(3));
    expect(markers(advanced)).toEqual(['1.', '2.', '3.', '10.', '11.']);
    const restarted = run(numbered(), restartNumbering(), at(2));
    const skipped = run(restarted, setNumberingValue(6, 'continue'), at(2));
    expect(markers(skipped)).toEqual(['1.', '2.', '6.', '7.', '8.']);
  });

  it("turns Set Numbering Value's choices into a command", () => {
    const restarted = run(run(numbered(), restartNumbering(), at(2)), () => true, at(2));
    const first = numberedItem(restarted)!;
    const after = (choice: Parameters<typeof valueCommand>[1]) =>
      markers(run(restarted, valueCommand(first, choice)));
    expect(after({ mode: 'new', advance: false, value: 4 })).toEqual([
      '1.',
      '2.',
      '4.',
      '5.',
      '6.',
    ]);
    expect(after({ mode: 'continue', advance: false, value: 9 })).toEqual([
      '1.',
      '2.',
      '3.',
      '4.',
      '5.',
    ]);
    expect(after({ mode: 'continue', advance: true, value: 9 })).toEqual([
      '1.',
      '2.',
      '9.',
      '10.',
      '11.',
    ]);
    const middle = run(restarted, () => true, at(3));
    const carried = valueCommand(numberedItem(middle)!, {
      mode: 'continue',
      advance: false,
      value: 9,
    });
    expect(markers(run(middle, carried))).toEqual(['1.', '2.', '1.', '2.', '3.']);
  });

  it('previews an item after a change, leaving the document alone', () => {
    const state = run(numbered(), () => true, at(1));
    expect(itemAfter(state, setNumberingValue(4, 'new'))).toMatchObject({ value: 4, text: '4.' });
    expect(markers(state)).toEqual(['1.', '2.', '3.', '4.', '5.']);
  });
});
