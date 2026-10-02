import { NodeSelection, type Command } from 'prosemirror-state';

import type { BoxAttrs } from '../../shared/model/box';
import { schema } from '../../shared/model/schema';

/** A sizing handle, by the compass point it sits at. */
export type HandleDir = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

export const HANDLES: readonly HandleDir[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

/** The smallest a box can be sized to, a tenth of an inch. */
export const MIN_SIZE = 7.2;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * A box sized by dragging handle `dir` by `dx` and `dy` points; `height`
 * is its height as drawn, for a box that grows with its text. Dragging
 * the top or left edge moves the box so the opposite edge stays put, and
 * a box dragged only sideways keeps growing with its text.
 */
export function resized(
  attrs: BoxAttrs,
  dir: HandleDir,
  dx: number,
  dy: number,
  height: number,
): Partial<BoxAttrs> {
  const out: Partial<BoxAttrs> = {};
  if (dir.includes('e')) out.width = round(Math.max(MIN_SIZE, attrs.width + dx));
  if (dir.includes('w')) {
    const width = Math.max(MIN_SIZE, attrs.width - dx);
    out.width = round(width);
    out.x = round(attrs.x + attrs.width - width);
  }
  if (dir.includes('s')) out.height = round(Math.max(MIN_SIZE, height + dy));
  if (dir.includes('n')) {
    const next = Math.max(MIN_SIZE, height - dy);
    out.height = round(next);
    out.y = round(attrs.y + height - next);
  }
  return out;
}

/**
 * Changes the box at `pos` and, when `anchor` is given, moves it to just
 * before the block there, as Word moves a shape's anchor with it. The box
 * is left selected.
 */
export function placeBox(pos: number, attrs: Partial<BoxAttrs>, anchor: number | null): Command {
  return (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    if (node?.type !== schema.nodes.text_box) return false;
    if (dispatch) {
      const moved = node.type.create({ ...node.attrs, ...attrs }, node.content, node.marks);
      const tr = state.tr;
      let at = pos;
      if (anchor === null || anchor === pos || anchor === pos + node.nodeSize)
        tr.setNodeMarkup(pos, null, moved.attrs);
      else {
        tr.delete(pos, pos + node.nodeSize);
        at = tr.mapping.map(anchor);
        tr.insert(at, moved);
      }
      dispatch(tr.setSelection(NodeSelection.create(tr.doc, at)));
    }
    return true;
  };
}
