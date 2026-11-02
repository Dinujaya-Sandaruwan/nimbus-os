import type { Node as PMNode } from 'prosemirror-model';
import type { Command, EditorState, Transaction } from 'prosemirror-state';

import { numOf, sameLevel } from '../../shared/editor/lists';
import { selectedParagraphs } from '../../shared/editor/paragraph';
import { docAttrs } from '../../shared/model/document';
import { ListCounter, listLevel, restartList } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';
import type { NumLevel, NumRef } from '../../shared/model/types';

/**
 * Restart at 1, Continue Numbering and Set Numbering Value. Restarting
 * moves the item and the rest of its list to a new instance that starts
 * again; continuing moves them into the list before it.
 */

export interface NumberedItem {
  /** Where the paragraph starts. */
  pos: number;
  num: NumRef;
  level: NumLevel;
  /** Its number at its own level, and the marker drawn with it. */
  value: number;
  text: string;
  /** Whether it is the first paragraph of its list instance. */
  first: boolean;
}

function itemAt(doc: PMNode, target: number, ref: NumRef): NumberedItem | null {
  const { numbering } = docAttrs(doc);
  const counter = new ListCounter(numbering);
  let found: NumberedItem | null = null;
  let first = true;
  doc.descendants((node, pos) => {
    if (found) return false;
    if (node.type !== schema.nodes.paragraph) return true;
    const num = numOf(node);
    const text = counter.next(num);
    if (pos !== target) {
      if (num?.numId === ref.numId) first = false;
      return false;
    }
    const level = listLevel(numbering, ref);
    const value = counter.value;
    if (level && level.format !== 'bullet' && text !== null && value !== null) {
      found = { pos, num: ref, level, value, text, first };
    }
    return false;
  });
  return found;
}

/** The numbered list item the selection starts in, or null outside one. */
export function numberedItem(state: EditorState): NumberedItem | null {
  const [para] = selectedParagraphs(state);
  const num = para && numOf(para.node);
  return para && num ? itemAt(state.doc, para.pos, num) : null;
}

/**
 * The list instance before `item` that it would carry on: the nearest
 * one that draws its level the same.
 */
function previousList(doc: PMNode, item: NumberedItem): string | null {
  const { numbering } = docAttrs(doc);
  let found: string | null = null;
  doc.nodesBetween(0, item.pos, (node) => {
    if (node.type !== schema.nodes.paragraph) return true;
    const num = numOf(node);
    if (num && num.numId !== item.num.numId) {
      const level = listLevel(numbering, { numId: num.numId, level: item.num.level });
      if (sameLevel(level, item.level)) found = num.numId;
    }
    return false;
  });
  return found;
}

/** Moves the item and every later paragraph of its list instance to `numId`. */
function moveItems(tr: Transaction, item: NumberedItem, numId: string): Transaction {
  tr.doc.descendants((node, pos) => {
    if (node.type !== schema.nodes.paragraph) return true;
    const num = numOf(node);
    if (pos >= item.pos && num?.numId === item.num.numId) {
      tr.setNodeAttribute(pos, 'num', { ...num, numId });
    }
    return false;
  });
  return tr;
}

/**
 * Starts the item's list again at `start` (the level's own start if not
 * given) from the item on, as a new instance of the same list.
 */
export function restartNumbering(start?: number): Command {
  return (state, dispatch) => {
    const item = numberedItem(state);
    if (!item) return false;
    const restarted = restartList(
      docAttrs(state.doc).numbering,
      item.num.numId,
      item.num.level,
      start,
    );
    if (!restarted) return false;
    if (dispatch) {
      const tr = state.tr.setDocAttribute('numbering', restarted.numbering);
      dispatch(moveItems(tr, item, restarted.numId).scrollIntoView());
    }
    return true;
  };
}

/** Joins the first item of a list, and the rest of it, to the list before it. */
export const continueNumbering: Command = (state, dispatch) => {
  const item = numberedItem(state);
  const previous = item?.first ? previousList(state.doc, item) : null;
  if (!item || !previous) return false;
  if (dispatch) dispatch(moveItems(state.tr, item, previous).scrollIntoView());
  return true;
};

/**
 * Set Numbering Value: starts a new list at `value`, or carries on the
 * list before, numbering from `value` on when it is given.
 */
export function setNumberingValue(value: number, mode: 'new' | 'continue'): Command {
  return (state, dispatch, view) => {
    if (mode === 'new') return restartNumbering(value)(state, dispatch, view);
    const item = numberedItem(state);
    if (!item) return false;
    const into = item.first ? previousList(state.doc, item) : item.num.numId;
    if (!into) return false;
    const { numbering } = docAttrs(state.doc);
    const advanced = restartList(numbering, into, item.num.level, value);
    if (!advanced) return false;
    if (dispatch) {
      const tr = state.tr.setDocAttribute('numbering', advanced.numbering);
      dispatch(moveItems(tr, item, advanced.numId).scrollIntoView());
    }
    return true;
  };
}

/** The Set Numbering Value dialog's name in the store. */
export const SET_VALUE_DIALOG = 'setNumberingValue';

/** What the Set Numbering Value dialog has chosen. */
export interface ValueChoice {
  mode: 'new' | 'continue';
  /** Continuing, whether to skip ahead to `value`. */
  advance: boolean;
  value: number;
}

const unchanged: Command = () => true;

/**
 * What OK does with the dialog's choices. Continuing without advancing
 * joins the list before, or leaves an item already carrying on alone.
 */
export function valueCommand(item: NumberedItem, choice: ValueChoice): Command {
  if (choice.mode === 'new') return setNumberingValue(choice.value, 'new');
  if (choice.advance) return setNumberingValue(choice.value, 'continue');
  return item.first ? continueNumbering : unchanged;
}

/** The item as it would be after `command`, for the dialog's preview. */
export function itemAfter(state: EditorState, command: Command): NumberedItem | null {
  const item = numberedItem(state);
  if (!item) return null;
  let next = state;
  if (!command(state, (tr) => (next = state.apply(tr)))) return null;
  const num = numOf(next.doc.nodeAt(item.pos) ?? schema.nodes.paragraph.create());
  return num ? itemAt(next.doc, item.pos, num) : null;
}
