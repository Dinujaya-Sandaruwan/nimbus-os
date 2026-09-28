import type { Node as PMNode } from 'prosemirror-model';
import type { Command, EditorState, Transaction } from 'prosemirror-state';

import { selectedParagraphs } from '../../shared/editor/paragraph';
import { wordAt } from '../../shared/editor/word';
import { docAttrs } from '../../shared/model/document';
import { characterStyle } from '../../shared/model/runs';
import { schema } from '../../shared/model/schema';
import type { NumRef, Numbering, StyleDef } from '../../shared/model/types';

/**
 * Applying a style as Word does from the gallery, the Styles pane and the
 * style shortcuts. A paragraph style restyles the selected paragraphs,
 * keeping their direct formatting; a character style marks the selected
 * text, or the word at the cursor. A linked style used on part of one
 * paragraph applies as its character half.
 */

/** Styles the document uses, for the gallery to show those hidden until used. */
export function usedStyles(doc: PMNode): Set<string> {
  const used = new Set<string>();
  doc.descendants((node) => {
    if (node.type === schema.nodes.paragraph) used.add(String(node.attrs.style));
    const style = characterStyle(node.marks);
    if (style) used.add(style);
    return true;
  });
  return used;
}

/** Styles the gallery and pane show: those used, and each heading after one used, as Word does. */
export function shownStyles(used: ReadonlySet<string>): Set<string> {
  const shown = new Set(used);
  for (const id of used) {
    const level = /^Heading(\d)$/.exec(id)?.[1];
    if (level && Number(level) < 9) shown.add(`Heading${Number(level) + 1}`);
  }
  return shown;
}

/**
 * The style the selection is in, for the gallery to highlight: the
 * character style at the cursor when there is one, else the paragraph's.
 */
export function currentStyle(state: EditorState): string | null {
  const { $from } = state.selection;
  const marks = state.storedMarks ?? $from.marks();
  const character = characterStyle(marks);
  if (character) return character;
  return $from.parent.type === schema.nodes.paragraph ? String($from.parent.attrs.style) : null;
}

/** The list a style's paragraphs join, when a list has a level bound to it and is in use. */
function boundList(doc: PMNode, numbering: Numbering, style: string): NumRef | null {
  let found: NumRef | null = null;
  doc.descendants((node) => {
    if (found) return false;
    const num = node.attrs.num as NumRef | null | undefined;
    if (!num) return true;
    const abstractId = numbering.nums[num.numId]?.abstractId;
    const levels = abstractId ? numbering.abstracts[abstractId]?.levels : undefined;
    const level = levels?.findIndex((one) => one.style === style) ?? -1;
    if (level >= 0) found = { numId: num.numId, level };
    return false;
  });
  return found;
}

/** Whether a paragraph's list level is bound to its style, so it leaves the list with it. */
function boundToStyle(numbering: Numbering, node: PMNode): boolean {
  const num = node.attrs.num as NumRef | null;
  if (!num) return false;
  const abstractId = numbering.nums[num.numId]?.abstractId;
  const level = abstractId ? numbering.abstracts[abstractId]?.levels[num.level] : undefined;
  return level?.style !== undefined && level.style === node.attrs.style;
}

function setParagraphStyle(state: EditorState, style: StyleDef, tr: Transaction) {
  const { numbering } = docAttrs(state.doc);
  const list = boundList(state.doc, numbering, style.id);
  for (const { node, pos } of selectedParagraphs(state)) {
    const attrs: Record<string, unknown> = { ...node.attrs, style: style.id };
    if (list) attrs.num = list;
    else if (boundToStyle(numbering, node)) attrs.num = null;
    tr.setNodeMarkup(pos, undefined, attrs);
  }
}

function setCharacterStyle(from: number, to: number, id: string | null, tr: Transaction) {
  const type = schema.marks.char_style;
  tr.removeMark(from, to, type);
  if (id) tr.addMark(from, to, type.create({ id }));
}

/** Whether the selection is part of one paragraph rather than whole paragraphs. */
function partOfParagraph(state: EditorState): boolean {
  const { $from, $to, empty } = state.selection;
  if (empty || $from.parent !== $to.parent) return false;
  return $from.parentOffset > 0 || $to.parentOffset < $to.parent.content.size;
}

/**
 * Applies a style by id to the selection. With `linked` off, as the Styles
 * pane's Disable Linked Styles sets it, a linked style is only a paragraph style.
 */
export function applyStyle(id: string, linked = true): Command {
  return (state, dispatch) => {
    const style = docAttrs(state.doc).styles.byId[id];
    if (!style || (style.type !== 'paragraph' && style.type !== 'character')) return false;
    if (!dispatch) return true;
    const tr = state.tr;
    const { from, to, empty, $from } = state.selection;
    if (style.type === 'paragraph' && !(linked && style.link && partOfParagraph(state))) {
      setParagraphStyle(state, style, tr);
    } else {
      const character = style.type === 'character' ? style.id : (style.link ?? null);
      const range = empty ? wordAt($from) : { from, to };
      if (range) setCharacterStyle(range.from, range.to, character, tr);
      else {
        const marks = (state.storedMarks ?? $from.marks()).filter(
          (mark) => mark.type !== schema.marks.char_style,
        );
        tr.setStoredMarks(
          character ? [...marks, schema.marks.char_style.create({ id: character })] : marks,
        );
      }
    }
    dispatch(tr.scrollIntoView());
    return true;
  };
}
