import { Selection, type Command } from 'prosemirror-state';

import { DEFAULT_LINE, type BoxAttrs, type BoxLine, type BoxWrap } from '../../shared/model/box';

import { MIN_SIZE } from './placeBox';
import { textBoxAt } from './textBox';

/** Shape Format's commands, on the box selected or being typed in. */

/** Wrap Text's choices in Word's order and words. */
export const WRAPS: { wrap: BoxWrap; label: string }[] = [
  { wrap: 'square', label: 'Square' },
  { wrap: 'topBottom', label: 'Top and Bottom' },
  { wrap: 'behind', label: 'Behind Text' },
  { wrap: 'front', label: 'In Front of Text' },
];

/** Shape Outline ▸ Weight's choices, in points. */
export const LINE_WEIGHTS = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6];

/** The largest a box can be, Word's 22 inches. */
export const MAX_SIZE = 1584;

/** Changes the box's attributes, keeping the selection where it is. */
export function setBoxAttrs(attrs: Partial<BoxAttrs>): Command {
  return (state, dispatch) => {
    const found = textBoxAt(state);
    if (!found) return false;
    if (dispatch) {
      const tr = state.tr.setNodeMarkup(found.pos, null, { ...found.node.attrs, ...attrs });
      dispatch(tr.setSelection(Selection.fromJSON(tr.doc, state.selection.toJSON())));
    }
    return true;
  };
}

/** Sizes the box, within Word's limits; a null height grows with the text. */
export function setBoxSize(size: { width?: number; height?: number | null }): Command {
  const clamp = (value: number) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, value));
  const attrs: Partial<BoxAttrs> = {};
  if (size.width !== undefined) attrs.width = clamp(size.width);
  if (size.height !== undefined) attrs.height = size.height === null ? null : clamp(size.height);
  return setBoxAttrs(attrs);
}

/**
 * Shape Outline: a colour gives the box a line, keeping its weight; a
 * weight keeps its colour. Either starts from Word's default line.
 */
export function setBoxLine(change: Partial<BoxLine> | null): Command {
  return (state, dispatch) => {
    const found = textBoxAt(state);
    if (!found) return false;
    const current = (found.node.attrs as BoxAttrs).line ?? DEFAULT_LINE;
    const line = change && { ...current, ...change };
    return setBoxAttrs({ line })(state, dispatch);
  };
}
