import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/**
 * Moves the cursor to a point outside the selection, as a right-click in
 * Word does so its menu acts there; a click in the selection keeps it.
 */
export function selectAt(view: EditorView, x: number, y: number): void {
  const at = view.posAtCoords({ left: x, top: y });
  if (!at) return;
  const { from, to } = view.state.selection;
  if (at.pos >= from && at.pos <= to) return;
  const { state } = view;
  view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(at.pos))));
}
