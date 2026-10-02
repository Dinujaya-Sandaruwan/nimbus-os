import { keymap } from 'prosemirror-keymap';
import type { Command, EditorState, Plugin } from 'prosemirror-state';
import { isInTable } from 'prosemirror-tables';

import { numOf, removeList, stepListLevel } from '../../shared/editor/lists';
import { selectedParagraphs } from '../../shared/editor/paragraph';
import { docAttrs } from '../../shared/model/document';
import { listLevel } from '../../shared/model/numbering';
import type { ParaProps } from '../../shared/model/types';

/**
 * Whether Tab acts on list levels: every selected paragraph is a list
 * item, and the selection spans items or starts at one's beginning. In a
 * table, Tab moves between cells instead.
 */
function atItemStart(state: EditorState): boolean {
  if (isInTable(state)) return false;
  const paragraphs = selectedParagraphs(state);
  if (!paragraphs.length || paragraphs.some(({ node }) => !numOf(node))) return false;
  return paragraphs.length > 1 || state.selection.$from.parentOffset === 0;
}

/** Tab and Shift+Tab at the start of a list item move it a level in or out. */
export const shiftLevel =
  (delta: 1 | -1): Command =>
  (state, dispatch, view) =>
    atItemStart(state) && stepListLevel(delta)(state, dispatch, view);

/** The empty list item the cursor is in, if any. */
function emptyItem(state: EditorState) {
  const { empty, $from } = state.selection;
  const num = empty ? numOf($from.parent) : null;
  return num && $from.parent.content.size === 0 ? num : null;
}

/**
 * Enter on an empty list item ends the list there, as pressing it twice
 * does in Word; an item on a deeper level moves out a level first.
 */
export const endList: Command = (state, dispatch, view) => {
  const num = emptyItem(state);
  if (!num) return false;
  if (num.level > 0) return stepListLevel(-1)(state, dispatch, view);
  return removeList(state, dispatch, view);
};

/**
 * Backspace at the start of a list item takes its bullet or number away
 * and leaves the text where it was, at the level's indent.
 */
export const dropMarker: Command = (state, dispatch, view) => {
  const { empty, $from } = state.selection;
  const num = empty && $from.parentOffset === 0 ? numOf($from.parent) : null;
  if (!num) return false;
  if (!dispatch) return true;
  const level = listLevel(docAttrs(state.doc).numbering, num);
  let done = false;
  removeList(
    state,
    (tr) => {
      const props = $from.parent.attrs.props as ParaProps;
      if (level && props.indentLeft === undefined) {
        tr.setNodeAttribute($from.before(), 'props', {
          ...props,
          indentLeft: level.indent,
          indentFirst: 0,
        });
      }
      dispatch(tr);
      done = true;
    },
    view,
  );
  return done;
};

/** Word's list keys, ahead of the editor's own Tab, Enter and Backspace. */
export function listKeymap(): Plugin {
  return keymap({
    Tab: shiftLevel(1),
    'Shift-Tab': shiftLevel(-1),
    Enter: endList,
    Backspace: dropMarker,
  });
}
