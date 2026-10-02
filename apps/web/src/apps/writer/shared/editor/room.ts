import type { EditorState } from 'prosemirror-state';

import { docAttrs } from '../model/document';
import { textWidth } from '../model/page';
import { PX_PER_PT } from '../model/units';

/** A cell's padding either side of its text, 5.4 pt each, in pixels. */
export const CELL_PADDING = 2 * 5.4 * PX_PER_PT;

/**
 * The width something inserted at the cursor can fill, in pixels: the text
 * width of the page, or the text width of the cell it goes in; null in a
 * cell whose columns fit their contents.
 */
export function roomAt(state: EditorState): number | null {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.spec.tableRole !== 'cell') continue;
    const widths = node.attrs.colwidth as number[] | null;
    return widths ? widths.reduce((sum, width) => sum + width, 0) - CELL_PADDING : null;
  }
  return textWidth(docAttrs(state.doc).page) * PX_PER_PT;
}
