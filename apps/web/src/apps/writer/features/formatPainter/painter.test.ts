import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { schema } from '../../shared/model/schema';

import {
  copyFormat,
  formatPainter,
  holdPainter,
  paintSelection,
  painterMode,
  pasteFormat,
  stopPainter,
  togglePainter,
  wordAt,
} from './painter';

const { bold, font, link } = schema.marks;
const georgia = font.create({ family: 'Georgia' });

/** "Bold" in bold Georgia in a centred Heading1, then a Normal "plain words" with a link. */
function setup() {
  const doc = schema.nodes.doc.create(null, [
    schema.nodes.paragraph.create({ style: 'Heading1', props: { align: 'center' } }, [
      schema.text('Bold', [bold.create(), georgia]),
    ]),
    schema.nodes.paragraph.create(null, [
      schema.text('plain '),
      schema.text('words', [link.create({ href: 'https://example.com' })]),
    ]),
  ]);
  let state = EditorState.create({ doc, plugins: [formatPainter()] });
  const select = (from: number, to = from) => {
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
  };
  const exec = (command: typeof copyFormat) =>
    command(state, (tr) => {
      state = state.apply(tr);
    });
  return { select, exec, get: () => state };
}

const marksAt = (state: EditorState, pos: number) =>
  state.doc
    .resolve(pos)
    .marks()
    .map((mark) => mark.type.name)
    .sort();

describe('the Format Painter', () => {
  it('paints the character formatting of a selection once, then puts the brush away', () => {
    const { select, exec, get } = setup();
    select(2, 4);
    exec(togglePainter);
    expect(painterMode(get())).toBe('once');
    select(7, 12); // "plain"
    exec(paintSelection);
    expect(marksAt(get(), 9)).toEqual(['bold', 'font']);
    // A word, not the whole paragraph, so the paragraph keeps Normal.
    expect(get().doc.child(1).attrs.style).toBe('Normal');
    expect(painterMode(get())).toBeNull();
    expect(exec(paintSelection)).toBe(false);
  });

  it('paints the word clicked, keeping its link, and takes the paragraph from a cursor', () => {
    const { select, exec, get } = setup();
    select(3);
    exec(togglePainter);
    select(15); // Inside "words".
    exec(paintSelection);
    expect(marksAt(get(), 15)).toEqual(['bold', 'font', 'link']);
    expect(marksAt(get(), 9)).toEqual([]);
    expect(get().doc.child(1).attrs.style).toBe('Heading1');
    expect(get().doc.child(1).attrs.props).toEqual({ align: 'center' });
  });

  it('keeps painting after a double-click until Escape', () => {
    const { select, exec, get } = setup();
    select(2, 4);
    // A double-click's two clicks come first.
    exec(togglePainter);
    exec(togglePainter);
    exec(holdPainter);
    select(7, 12);
    exec(paintSelection);
    select(13, 18);
    exec(paintSelection);
    expect(painterMode(get())).toBe('sticky');
    expect(marksAt(get(), 15)).toContain('bold');
    exec(stopPainter);
    expect(painterMode(get())).toBeNull();
  });

  it('copies and pastes formatting with the keys', () => {
    const { select, exec, get } = setup();
    expect(exec(pasteFormat)).toBe(false);
    select(2, 4);
    exec(copyFormat);
    expect(painterMode(get())).toBeNull();
    select(7, 12);
    exec(pasteFormat);
    expect(marksAt(get(), 9)).toEqual(['bold', 'font']);
  });

  it('finds the word around a position', () => {
    const { get } = setup();
    expect(wordAt(get().doc.resolve(9))).toEqual({ from: 7, to: 12 });
    expect(wordAt(get().doc.resolve(13))).toEqual({ from: 13, to: 18 });
  });
});
