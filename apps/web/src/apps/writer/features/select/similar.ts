import { Mark, type Node as PMNode } from 'prosemirror-model';
import type { Command, EditorState } from 'prosemirror-state';

import { MultiSelection } from '../../shared/editor/multiSelection';
import { schema } from '../../shared/model/schema';

/** Marks that say who wrote or commented on text, not how it looks. */
const NOT_FORMATTING = new Set([
  schema.marks.comment,
  schema.marks.insertion,
  schema.marks.deletion,
]);

const formatting = (marks: readonly Mark[]): readonly Mark[] =>
  marks.filter((mark) => !NOT_FORMATTING.has(mark.type));

/** The formatting to match: the paragraph's style and the marks on the text at the selection. */
function sample(state: EditorState): { style: unknown; marks: readonly Mark[] } {
  const { $from, empty } = state.selection;
  const text = !empty && $from.nodeAfter?.isText ? $from.nodeAfter : null;
  return { style: $from.parent.attrs.style, marks: formatting(text?.marks ?? $from.marks()) };
}

/**
 * Word's Select Text with Similar Formatting: every stretch of text in
 * a paragraph of the same style with the same formatting as the text at
 * the selection, adjoining text in a paragraph joined into one piece.
 */
export function similarText(state: EditorState): { from: number; to: number }[] {
  const { style, marks } = sample(state);
  const spans: { from: number; to: number }[] = [];
  state.doc.descendants((node: PMNode, pos, parent) => {
    if (!node.isText) return;
    if (parent?.attrs.style !== style) return;
    const own = formatting(node.marks);
    if (!Mark.sameSet(own, marks)) return;
    const last = spans.at(-1);
    if (last?.to === pos) last.to = pos + node.nodeSize;
    else spans.push({ from: pos, to: pos + node.nodeSize });
  });
  return spans;
}

export const selectSimilarText: Command = (state, dispatch) => {
  const selection = MultiSelection.create(state.doc, similarText(state));
  if (!selection) return false;
  dispatch?.(state.tr.setSelection(selection));
  return true;
};
