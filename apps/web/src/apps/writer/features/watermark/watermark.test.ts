import { EditorState, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../shared/model/document';

import {
  autoSize,
  currentWatermark,
  sameWatermark,
  setWatermark,
  textWatermark,
  WATERMARK_GALLERY,
} from './watermark';

function apply(state: EditorState, command: Command) {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

const blank = () => EditorState.create({ doc: createDocument({ locale: 'en-US' }) });

describe('watermarks', () => {
  it('starts without one, and marks and unmarks the pages', () => {
    const state = blank();
    expect(currentWatermark(state)).toBeNull();
    const marked = apply(state, setWatermark(textWatermark('DRAFT')));
    expect(currentWatermark(marked)).toEqual({
      kind: 'text',
      text: 'DRAFT',
      font: 'Calibri',
      color: '#c0c0c0',
      diagonal: true,
      semitransparent: true,
    });
    expect(currentWatermark(apply(marked, setWatermark(null)))).toBeNull();
    expect(docAttrs(marked.doc).watermark?.text).toBe('DRAFT');
  });

  it('refuses a text watermark with no text, or a picture with no picture', () => {
    const state = blank();
    expect(setWatermark(textWatermark('  '))(state)).toBe(false);
    expect(setWatermark({ kind: 'picture', diagonal: false, semitransparent: true })(state)).toBe(
      false,
    );
  });

  it('offers each text diagonally and across', () => {
    const names = WATERMARK_GALLERY.flatMap(({ presets }) => presets.map(({ name }) => name));
    expect(names).toEqual([
      'CONFIDENTIAL 1',
      'CONFIDENTIAL 2',
      'DO NOT COPY 1',
      'DO NOT COPY 2',
      'DRAFT 1',
      'DRAFT 2',
      'SAMPLE 1',
      'SAMPLE 2',
      'ASAP 1',
      'ASAP 2',
      'URGENT 1',
      'URGENT 2',
    ]);
    const draft = WATERMARK_GALLERY[1]?.presets[1]?.watermark ?? null;
    expect(draft?.diagonal).toBe(false);
    expect(sameWatermark(draft, textWatermark('DRAFT', false))).toBe(true);
    expect(sameWatermark(draft, textWatermark('DRAFT', true))).toBe(false);
  });

  it('sizes Auto text to cross the text area, and no taller than it', () => {
    const area = { width: 468, height: 648 };
    expect(autoSize(area, 6, false)).toBe(78);
    expect(autoSize(area, 6, true)).toBeCloseTo((468 * Math.SQRT2) / 7);
    expect(autoSize(area, 0.5, false)).toBe(540);
  });
});
