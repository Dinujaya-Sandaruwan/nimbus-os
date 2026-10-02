import { TextSelection, type Command, type Transaction } from 'prosemirror-state';

import { insertPageBreak } from '../../shared/editor/base';
import { schema } from '../../shared/model/schema';

/**
 * Insert ▸ Blank Page: a page break at the cursor, then an empty page
 * with the cursor on it, the text that followed moved to the page after.
 */
export const insertBlankPage: Command = (state, dispatch) => {
  if (!dispatch) return insertPageBreak(state);
  let tr = null as Transaction | null;
  insertPageBreak(state, (made) => (tr = made));
  if (!tr) return false;
  const $after = tr.selection.$from;
  const at = $after.before();
  const blank = schema.nodes.paragraph.create({ ...$after.parent.attrs, num: null });
  tr.insert(at, [blank, schema.nodes.page_break.create()]);
  dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView());
  return true;
};
