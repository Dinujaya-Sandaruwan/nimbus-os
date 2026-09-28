import { baseKeymap, chainCommands, splitBlockAs } from 'prosemirror-commands';
import { dropCursor } from 'prosemirror-dropcursor';
import { gapCursor } from 'prosemirror-gapcursor';
import { history, redo, undo } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import type { Command, Plugin } from 'prosemirror-state';
import {
  addRowAfter,
  columnResizing,
  goToNextCell,
  isInTable,
  tableEditing,
} from 'prosemirror-tables';

import { docAttrs } from '../model/document';
import { listLevel } from '../model/numbering';
import { nextStyle } from '../model/resolve';
import { schema } from '../model/schema';
import type { NumRef, ParaProps } from '../model/types';

import { inactiveSelectionPlugin } from './inactiveSelection';
import { withCtrl } from './keys';
import { multiSelectionPlugin } from './multiSelection';
import { scrollUnfocusedPlugin } from './scrollUnfocused';
import { WriterTableView } from './tableView';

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
  const { styles, numbering } = docAttrs(state.doc);
  const split = splitBlockAs((node, atEnd) => {
    if (node.type !== schema.nodes.paragraph) return null;
    const current = String(node.attrs.style);
    const style = atEnd ? nextStyle(styles, current) : current;
    // A heading numbered by its style leaves the list with the style.
    const num = node.attrs.num as NumRef | null;
    const bound = num && style !== current && listLevel(numbering, num)?.style === current;
    // The drop cap stays with the paragraph it begins.
    const props: ParaProps = { ...(node.attrs.props as ParaProps) };
    delete props.dropCap;
    return {
      type: node.type,
      attrs: { ...(node.attrs as Record<string, unknown>), style, num: bound ? null : num, props },
    };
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

/** Tab: a tab character, or the next cell in a table. */
export const insertTab: Command = (state, dispatch) => {
  dispatch?.(state.tr.replaceSelectionWith(schema.nodes.tab.create()).scrollIntoView());
  return true;
};

/**
 * Tab and Shift+Tab in a table select the next or previous cell's text;
 * Tab in the last cell adds a row, as Word does.
 */
export const moveCell =
  (direction: 1 | -1): Command =>
  (state, dispatch, view) => {
    if (!isInTable(state)) return false;
    if (goToNextCell(direction)(state, dispatch)) return true;
    if (direction > 0 && dispatch && addRowAfter(state, dispatch) && view) {
      goToNextCell(1)(view.state, view.dispatch);
    }
    return true;
  };

/**
 * Ctrl+Enter: a page break at the cursor. The paragraph splits around it,
 * or moves down whole when the cursor is at its start.
 */
export const insertPageBreak: Command = (state, dispatch) => {
  const { $from } = state.selection;
  if (!$from.parent.isTextblock || isInTable(state)) return false;
  const pageBreak = schema.nodes.page_break;
  if (!$from.node(-1).canReplaceWith($from.index(-1), $from.index(-1), pageBreak)) return false;
  if (!dispatch) return true;
  const marks = state.storedMarks ?? $from.marks();
  const tr = state.tr.deleteSelection();
  const $pos = tr.selection.$from;
  if ($pos.parentOffset > 0) {
    tr.split($pos.pos);
    tr.insert($pos.pos + 1, pageBreak.create());
  } else {
    tr.insert($pos.before(), pageBreak.create());
  }
  dispatch(tr.ensureMarks(marks).scrollIntoView());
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
        'Mod-Enter': insertPageBreak,
        Tab: chainCommands(moveCell(1), insertTab),
        // Shift+Tab outside a table keeps the focus in the document.
        'Shift-Tab': chainCommands(moveCell(-1), () => true),
      }),
    ),
    keymap(baseKeymap),
    dropCursor({ color: 'currentColor', width: 1.5 }),
    gapCursor(),
    columnResizing({ handleWidth: 5, cellMinWidth: 24, View: WriterTableView }),
    tableEditing(),
    inactiveSelectionPlugin(),
    multiSelectionPlugin(),
    scrollUnfocusedPlugin(),
  ];
}
