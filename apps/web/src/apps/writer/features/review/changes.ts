import type { MarkType, Node as PMNode } from 'prosemirror-model';
import { TextSelection, type Command, type Transaction } from 'prosemirror-state';

import { schema } from '../../shared/model/schema';

/**
 * Tracked changes someone else made, as they come in a Word document:
 * insertions and deletions are marks on the text. They can be stepped
 * through and accepted or rejected. Recording new ones isn't offered.
 */

const { insertion, deletion } = schema.marks;

interface Range {
  from: number;
  to: number;
}

const isTracked = (node: PMNode) =>
  !!(insertion?.isInSet(node.marks) ?? deletion?.isInSet(node.marks));

/** The runs of changed text in document order, adjacent ones of a kind as one. */
export function changesIn(doc: PMNode): Range[] {
  const ranges: Range[] = [];
  doc.descendants((node, pos) => {
    if (!node.isInline || !isTracked(node)) return true;
    const last = ranges[ranges.length - 1];
    if (last?.to === pos) last.to = pos + node.nodeSize;
    else ranges.push({ from: pos, to: pos + node.nodeSize });
    return false;
  });
  return ranges;
}

/** Takes out what carries `mark`, with paragraphs left with nothing else. */
function removeMarked(tr: Transaction, mark: MarkType): void {
  const spans: Range[] = [];
  tr.doc.descendants((node, pos, parent) => {
    if (
      node.type === schema.nodes.paragraph &&
      node.childCount &&
      (parent?.childCount ?? 0) > 1 &&
      node.children.every((child) => mark.isInSet(child.marks))
    ) {
      spans.push({ from: pos, to: pos + node.nodeSize });
      return false;
    }
    if (node.isInline && mark.isInSet(node.marks))
      spans.push({ from: pos, to: pos + node.nodeSize });
    return true;
  });
  for (const { from, to } of spans.reverse()) tr.delete(from, to);
}

const settle =
  (keep: MarkType, remove: MarkType): Command =>
  (state, dispatch) => {
    if (!changesIn(state.doc).length) return false;
    if (dispatch) {
      const tr = state.tr;
      removeMarked(tr, remove);
      tr.removeMark(0, tr.doc.content.size, keep);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** The insertions stay and the deletions go. */
export const acceptAllChanges: Command = settle(insertion, deletion);

/** The deletions stay and the insertions go. */
export const rejectAllChanges: Command = settle(deletion, insertion);

/** Selects the change after the selection, or before it, going round at the ends. */
export function goToChange(direction: 1 | -1): Command {
  return (state, dispatch) => {
    const ranges = changesIn(state.doc);
    if (!ranges.length) return false;
    const { from, to } = state.selection;
    const next =
      direction > 0
        ? (ranges.find((range) => range.from >= to) ?? ranges[0])
        : (ranges.findLast((range) => range.to <= from) ?? ranges[ranges.length - 1]);
    if (dispatch && next) {
      const selection = TextSelection.create(state.doc, next.from, next.to);
      dispatch(state.tr.setSelection(selection).scrollIntoView());
    }
    return true;
  };
}
