import type { EditorView } from 'prosemirror-view';

import { schema } from '../../shared/model/schema';

import type { LineBox } from './wordCount';

/**
 * The boxes the text between two positions is drawn in, to count its lines.
 * Text boxes are skipped unless they're counted too.
 */
export function lineBoxes(view: EditorView, from: number, to: number, extras: boolean): LineBox[] {
  const boxes: LineBox[] = [];
  const range = view.dom.ownerDocument.createRange();
  view.state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type === schema.nodes.text_box && !extras) return false;
    if (!node.isText) return true;
    const start = view.domAtPos(Math.max(from, pos));
    const end = view.domAtPos(Math.min(to, pos + node.nodeSize));
    try {
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);
    } catch {
      return false;
    }
    for (const rect of range.getClientRects()) boxes.push({ top: rect.top, bottom: rect.bottom });
    return false;
  });
  return boxes;
}
