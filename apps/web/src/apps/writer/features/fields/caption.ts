import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection, type Command, type Transaction } from 'prosemirror-state';

import { schema } from '../../shared/model/schema';

import { parseCode } from './fields';

/**
 * References ▸ Insert Caption: a Caption paragraph reading "Figure 1: ",
 * whose number is a SEQ field as in Word, so it stays right when pictures
 * move about (F9 updates it) and comes through in a Word document.
 */

export const CAPTION_LABELS = ['Figure', 'Table', 'Equation'] as const;
export type CaptionLabel = (typeof CAPTION_LABELS)[number];

/** Writes the running number into each caption with a label, in document order. */
function renumber(tr: Transaction, label: string): void {
  let count = 0;
  tr.doc.descendants((node, pos) => {
    if (node.type !== schema.nodes.field) return true;
    const code = parseCode(String(node.attrs.instr));
    if (code.name !== 'SEQ' || code.argument !== label) return false;
    count += 1;
    if (node.attrs.result !== String(count)) tr.setNodeAttribute(pos, 'result', String(count));
    return false;
  });
}

/** Where a caption belongs: after the block, except that a table's goes above it, as in Word. */
function captionPosition(doc: PMNode, from: number, to: number, label: CaptionLabel): number {
  const $from = doc.resolve(from);
  // A block selected whole is directly in the document, with no block around it.
  if (!$from.depth) return to;
  return label === 'Table' && $from.node(1).type === schema.nodes.table
    ? $from.before(1)
    : $from.after(1);
}

export function insertCaption(label: CaptionLabel): Command {
  return (state, dispatch) => {
    if (dispatch) {
      const { from, to } = state.selection;
      const at = captionPosition(state.doc, from, to, label);
      const field = schema.nodes.field.create({
        type: 'OTHER',
        instr: `SEQ ${label} \\* ARABIC`,
        result: '1',
      });
      const caption = schema.nodes.paragraph.create({ style: 'Caption' }, [
        schema.text(`${label} `),
        field,
        schema.text(': '),
      ]);
      const tr = state.tr.insert(at, caption);
      renumber(tr, label);
      const end = at + caption.nodeSize - 1;
      dispatch(tr.setSelection(TextSelection.create(tr.doc, end)).scrollIntoView());
    }
    return true;
  };
}
