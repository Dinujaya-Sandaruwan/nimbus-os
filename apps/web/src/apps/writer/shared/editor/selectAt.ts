import { NodeSelection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/**
 * Moves the cursor to a point outside the selection, as a right-click in
 * Word does so its menu acts there; a click in the selection keeps it.
 */
export function selectAt(view: EditorView, x: number, y: number): void {
  const at = view.posAtCoords({ left: x, top: y });
  if (!at) return;
  const { from, to } = view.state.selection;
  if (at.pos >= from && at.pos <= to && !view.state.selection.empty) return;
  const { state } = view;
  // On a picture or the like, its menu acts on it, not on the text beside it.
  const on = at.inside >= 0 ? state.doc.nodeAt(at.inside) : null;
  const selection =
    on?.isAtom && on.isInline && NodeSelection.isSelectable(on)
      ? NodeSelection.create(state.doc, at.inside)
      : TextSelection.near(state.doc.resolve(at.pos));
  view.dispatch(state.tr.setSelection(selection));
}

/**
 * A click on the page outside the text, in a margin or the empty part of a
 * page, puts the cursor on the nearest line, as Word does; Shift extends
 * the selection there. The point is kept inside the text so one below the
 * last line lands on it rather than nowhere.
 */
export function caretNear(view: EditorView, x: number, y: number, extend = false): void {
  const box = view.dom.getBoundingClientRect();
  const clamp = (value: number, low: number, high: number) =>
    Math.min(Math.max(value, low + 1), Math.max(high - 1, low + 1));
  const at = view.posAtCoords({
    left: clamp(x, box.left, box.right),
    top: clamp(y, box.top, box.bottom),
  });
  view.focus();
  if (!at) return;
  const { state } = view;
  const $pos = state.doc.resolve(at.pos);
  const selection = extend
    ? TextSelection.between(state.selection.$anchor, $pos)
    : TextSelection.near($pos);
  view.dispatch(state.tr.setSelection(selection).scrollIntoView());
}
