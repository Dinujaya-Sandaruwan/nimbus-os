import { baseKeymap, splitBlockAs } from 'prosemirror-commands';
import { dropCursor } from 'prosemirror-dropcursor';
import { gapCursor } from 'prosemirror-gapcursor';
import { history, redo, undo } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import type { Command, Plugin } from 'prosemirror-state';
import { columnResizing, tableEditing } from 'prosemirror-tables';

import { docAttrs } from '../model/document';
import { nextStyle } from '../model/resolve';
import { schema } from '../model/schema';

import { withCtrl } from './keys';

/**
 * Editing every Word document has: undo, typing, Enter and the table
 * machinery. Features add their own keymaps and plugins in front.
 */

/**
 * Enter as Word does it: the new paragraph keeps the paragraph's
 * formatting and the text formatting at the cursor, and at the end of a
 * paragraph takes the style's "style for following paragraph".
 */
export const splitParagraph: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const marks = state.storedMarks ?? ($to.parentOffset ? $from.marks() : null);
  const styles = docAttrs(state.doc).styles;
  const split = splitBlockAs((node, atEnd) => {
    if (node.type !== schema.nodes.paragraph) return null;
    const current = String(node.attrs.style);
    const style = atEnd ? nextStyle(styles, current) : current;
    return { type: node.type, attrs: { ...(node.attrs as Record<string, unknown>), style } };
  });
  return split(
    state,
    dispatch &&
      ((tr) => {
        if (marks) tr.ensureMarks(marks);
        dispatch(tr.scrollIntoView());
      }),
  );
};

/** Shift+Enter: a line break inside the paragraph. */
export const insertLineBreak: Command = (state, dispatch) => {
  dispatch?.(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView());
  return true;
};

export function basePlugins(): Plugin[] {
  return [
    history({ depth: 500, newGroupDelay: 600 }),
    keymap(
      withCtrl({
        'Mod-z': undo,
        'Mod-y': redo,
        'Shift-Mod-z': redo,
        Enter: splitParagraph,
        'Shift-Enter': insertLineBreak,
      }),
    ),
    keymap(baseKeymap),
    dropCursor({ color: 'currentColor', width: 1.5 }),
    gapCursor(),
    columnResizing({ handleWidth: 5, cellMinWidth: 24 }),
    tableEditing(),
  ];
}
