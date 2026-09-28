import type { Node as PMNode } from 'prosemirror-model';
import type { Command, EditorState } from 'prosemirror-state';

import { docAttrs } from '../model/document';
import { addList, LEVELS } from '../model/numbering';
import type { NumLevel, NumRef, ParaProps } from '../model/types';

import { selectedParagraphs } from './paragraph';

/**
 * Putting paragraphs in lists and taking them out, as the Bullets,
 * Numbering and Multilevel List buttons and the list keys do. A paragraph
 * names its list instance and level; the look lives in the document's
 * numbering.
 */

export const numOf = (node: PMNode): NumRef | null => (node.attrs.num as NumRef | null) ?? null;

export type ListKind = 'bullet' | 'number';

export const listKind = (level: NumLevel): ListKind =>
  level.format === 'bullet' ? 'bullet' : 'number';

/** Whether two levels draw the same marker, as the libraries tell their choices apart. */
export function sameLevel(a: NumLevel | undefined, b: NumLevel | undefined): boolean {
  return (
    !!a &&
    !!b &&
    a.format === b.format &&
    a.text === b.text &&
    (a.run?.font ?? '') === (b.run?.font ?? '')
  );
}

export interface SelectionList {
  numId: string;
  /** The level every selected paragraph is at, or null when they differ. */
  level: number | null;
  levels: NumLevel[];
}

/** The list every selected paragraph is in, or null when any is outside it. */
export function selectionList(state: EditorState): SelectionList | null {
  const nums = selectedParagraphs(state).map(({ node }) => numOf(node));
  const [first] = nums;
  if (!first || nums.some((num) => num?.numId !== first.numId)) return null;
  const { numbering } = docAttrs(state.doc);
  const num = numbering.nums[first.numId];
  const abstract = num ? numbering.abstracts[num.abstractId] : undefined;
  if (!abstract) return null;
  const level = nums.every((num) => num?.level === first.level) ? first.level : null;
  return { numId: first.numId, level, levels: abstract.levels };
}

/**
 * Word moves Normal paragraphs to List Paragraph as they join a list, for
 * its closer spacing, and back as they leave.
 */
const NORMAL = 'Normal';
const LIST_PARAGRAPH = 'ListParagraph';

/** The list the paragraph just before `pos` is in, for a new list item to carry on. */
function listBefore(doc: PMNode, pos: number): NumRef | null {
  const before = doc.resolve(pos).nodeBefore;
  return before ? numOf(before) : null;
}

/** Without the direct indents, so the list's indents show. */
function withoutIndents(props: ParaProps): ParaProps {
  const { indentLeft: _left, indentFirst: _first, ...rest } = props;
  return rest;
}

/**
 * Puts the selected paragraphs in a list drawn with `levels`. When they
 * are all in one list already, that list takes the new look at their
 * levels; otherwise they carry on the list just before them if it looks
 * the same, or start a new one. Paragraphs keep the level they had.
 * With `every`, a list the selection is in takes the new look at all its
 * levels, as it does when switching between bullets and numbers.
 */
export function applyList(levels: NumLevel[], every = false): Command {
  return (state, dispatch) => {
    const paragraphs = selectedParagraphs(state);
    if (!paragraphs.length) return false;
    if (!dispatch) return true;
    let { numbering } = docAttrs(state.doc);
    const tr = state.tr;
    const shared = selectionList(state);
    const sharedNum = shared ? numbering.nums[shared.numId] : undefined;
    const abstract = sharedNum ? numbering.abstracts[sharedNum.abstractId] : undefined;

    if (abstract) {
      const used = new Set(paragraphs.map(({ node }) => numOf(node)?.level ?? 0));
      numbering = {
        ...numbering,
        abstracts: {
          ...numbering.abstracts,
          [abstract.id]: {
            ...abstract,
            levels: abstract.levels.map((lvl, i) =>
              every || used.has(i) ? (levels[i] ?? lvl) : lvl,
            ),
          },
        },
      };
      dispatch(tr.setDocAttribute('numbering', numbering));
      return true;
    }

    const [first] = paragraphs;
    const before = first ? listBefore(state.doc, first.pos) : null;
    const previous = before ? numbering.nums[before.numId] : undefined;
    let numId: string;
    if (
      before &&
      previous &&
      sameLevel(numbering.abstracts[previous.abstractId]?.levels[0], levels[0])
    ) {
      numId = before.numId;
    } else {
      ({ numbering, numId } = addList(numbering, levels));
      tr.setDocAttribute('numbering', numbering);
    }
    for (const { node, pos } of paragraphs) {
      const level = numOf(node)?.level ?? before?.level ?? 0;
      tr.setNodeAttribute(pos, 'num', { numId, level });
      if (node.attrs.style === NORMAL) tr.setNodeAttribute(pos, 'style', LIST_PARAGRAPH);
      const props = node.attrs.props as ParaProps;
      const plain = withoutIndents(props);
      if (Object.keys(plain).length !== Object.keys(props).length)
        tr.setNodeAttribute(pos, 'props', plain);
    }
    dispatch(tr.scrollIntoView());
    return true;
  };
}

/** The level of `levels` bound to paragraph style `style`, or -1. */
export const boundLevel = (levels: NumLevel[], style: unknown): number =>
  levels.findIndex((level) => level.style !== undefined && level.style === style);

/**
 * Starts a list whose levels are bound to paragraph styles, as Word's
 * heading lists are. Every paragraph in one of those styles joins it at
 * its style's level, and the selected paragraphs take their level's style.
 */
export function applyStyleList(levels: NumLevel[]): Command {
  return (state, dispatch) => {
    const paragraphs = selectedParagraphs(state);
    if (!paragraphs.length) return false;
    if (!dispatch) return true;
    const { numbering, numId } = addList(docAttrs(state.doc).numbering, levels);
    const tr = state.tr.setDocAttribute('numbering', numbering);
    const selected = new Set(paragraphs.map(({ pos }) => pos));
    state.doc.descendants((node, pos) => {
      if (node.type.name !== 'paragraph') return true;
      const bound = boundLevel(levels, node.attrs.style);
      if (selected.has(pos)) {
        const level = bound >= 0 ? bound : (numOf(node)?.level ?? 0);
        const style = levels[level]?.style;
        if (style && style !== node.attrs.style) tr.setNodeAttribute(pos, 'style', style);
        tr.setNodeAttribute(pos, 'num', { numId, level });
        tr.setNodeAttribute(pos, 'props', withoutIndents(node.attrs.props as ParaProps));
      } else if (bound >= 0) {
        tr.setNodeAttribute(pos, 'num', { numId, level: bound });
      }
      return false;
    });
    dispatch(tr.scrollIntoView());
    return true;
  };
}

/** Takes the selected paragraphs out of their lists. */
export const removeList: Command = (state, dispatch) => {
  const listed = selectedParagraphs(state).filter(({ node }) => numOf(node));
  if (!listed.length) return false;
  if (dispatch) {
    const tr = state.tr;
    for (const { node, pos } of listed) {
      tr.setNodeAttribute(pos, 'num', null);
      if (node.attrs.style === LIST_PARAGRAPH) tr.setNodeAttribute(pos, 'style', NORMAL);
    }
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/**
 * The Bullets and Numbering buttons: off when the selection is already a
 * list of that kind, else on with `levels`.
 */
export function toggleList(levels: NumLevel[]): Command {
  return (state, dispatch, view) => {
    const shared = selectionList(state);
    const at = shared?.levels[shared.level ?? 0];
    const wanted = levels[shared?.level ?? 0] ?? levels[0];
    if (at && wanted && listKind(at) === listKind(wanted)) return removeList(state, dispatch, view);
    return applyList(levels)(state, dispatch, view);
  };
}

/** Moves every selected list paragraph to `level`. */
export function setListLevel(level: number): Command {
  return changeLevels(() => level);
}

/**
 * Moves the selected list paragraphs `delta` levels deeper (or up for a
 * negative delta). Fails when any selected paragraph is outside a list.
 */
export function stepListLevel(delta: number): Command {
  return changeLevels((level) => level + delta);
}

function changeLevels(next: (level: number) => number): Command {
  return (state, dispatch) => {
    const paragraphs = selectedParagraphs(state);
    if (!paragraphs.length || paragraphs.some(({ node }) => !numOf(node))) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const { node, pos } of paragraphs) {
        const num = numOf(node);
        if (!num) continue;
        const level = Math.min(LEVELS - 1, Math.max(0, next(num.level)));
        if (level !== num.level) tr.setNodeAttribute(pos, 'num', { ...num, level });
      }
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}
