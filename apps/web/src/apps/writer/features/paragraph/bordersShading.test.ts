import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { selectionRun } from '../../shared/editor/format';
import { createDocument, docAttrs } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { ParaProps } from '../../shared/model/types';

import {
  applyBordersShading,
  borderDraft,
  boxSetting,
  clickSide,
  paragraphSpace,
  PEN,
  pickPen,
  pickSetting,
  widthLabel,
} from './bordersShading';

function stateOf(from = 2, to = from): EditorState {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create(null, schema.text('Some text')),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

function run(state: EditorState, command: Command): { state: EditorState; steps: number } {
  let next = state;
  let steps = 0;
  command(state, (tr) => {
    steps += 1;
    next = next.apply(tr);
  });
  return { state: next, steps };
}

const props = (state: EditorState) => state.doc.child(0).attrs.props as ParaProps;
const red = { ...PEN, color: '#FF0000' };

describe('Borders and Shading', () => {
  it('writes widths as Word does', () => {
    expect(widthLabel(0.25)).toBe('¼ pt');
    expect(widthLabel(2.25)).toBe('2 ¼ pt');
    expect(widthLabel(3)).toBe('3 pt');
  });

  it('tells None, Box and Custom apart', () => {
    const box = pickSetting(borderDraft({}), 'box', paragraphSpace);
    expect(box.setting).toBe('box');
    expect(boxSetting(box.borders)).toBe('box');
    expect(box.borders.left).toEqual({ ...PEN, space: 4 });
    expect(box.borders.top).toEqual({ ...PEN, space: 1 });
    expect(boxSetting({ top: box.borders.top })).toBe('custom');
    expect(boxSetting({})).toBe('none');
  });

  it('redraws a box in a new pen, and keeps a new pen for the next side in Custom', () => {
    const none = borderDraft({});
    const boxed = pickPen(none, { color: '#FF0000' }, paragraphSpace);
    expect(boxed.setting).toBe('box');
    expect(boxed.borders.bottom?.color).toBe('#FF0000');

    const custom = pickSetting(boxed, 'custom', paragraphSpace);
    const thick = pickPen(custom, { width: 3 }, paragraphSpace);
    expect(thick.borders.bottom?.width).toBe(0.5);
    const between = clickSide(thick, 'between', paragraphSpace);
    expect(between.borders.between).toEqual({ ...red, width: 3, space: 1 });
    expect(between.setting).toBe('custom');
  });

  it('takes a side away when clicked in its own pen, and redraws it in another', () => {
    const top = clickSide(borderDraft({}), 'top', paragraphSpace);
    expect(top.borders.top).toEqual({ ...PEN, space: 1 });
    expect(clickSide(top, 'top', paragraphSpace).borders).toEqual({});
    expect(clickSide(top, 'top', paragraphSpace).setting).toBe('none');
    const recolored = clickSide(
      pickPen({ ...top, setting: 'custom' }, red, paragraphSpace),
      'top',
      paragraphSpace,
    );
    expect(recolored.borders.top?.color).toBe('#FF0000');
  });

  it('borders and shades the paragraphs, and the page, in one step', () => {
    const { borders } = pickSetting(borderDraft({}), 'box', paragraphSpace);
    const page = { top: { ...red, space: 24 } };
    const { state, steps } = run(
      stateOf(),
      applyBordersShading({ applyTo: 'paragraph', borders, shading: '#FFFF00', page }),
    );
    expect(steps).toBe(1);
    expect(props(state).borders).toEqual(borders);
    expect(props(state).shading).toBe('#FFFF00');
    expect(docAttrs(state.doc).page.borders).toEqual(page);

    const cleared = run(state, applyBordersShading({ applyTo: 'paragraph', page: {} })).state;
    expect(docAttrs(cleared.doc).page.borders).toBeUndefined();
  });

  it('boxes and shades the selected text instead of the paragraph', () => {
    const { borders } = pickSetting(borderDraft({}), 'box', paragraphSpace);
    const { state } = run(
      stateOf(1, 5),
      applyBordersShading({ applyTo: 'text', borders, shading: '#FFFF00' }),
    );
    expect(props(state)).toEqual({});
    const run1 = selectionRun(state);
    expect(run1.border).toEqual({ ...PEN, space: 0 });
    expect(run1.shading).toBe('#FFFF00');
  });
});
