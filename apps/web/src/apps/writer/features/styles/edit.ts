import type { Mark, Node as PMNode } from 'prosemirror-model';
import type { Command, EditorState, Transaction } from 'prosemirror-state';

import { selectedParagraphs } from '../../shared/editor/paragraph';
import { docAttrs } from '../../shared/model/document';
import {
  displayName,
  mergePara,
  mergeRun,
  resolveCharacterStyle,
  resolveParagraphStyle,
} from '../../shared/model/resolve';
import { characterStyle, directRun, FORMAT_MARKS } from '../../shared/model/runs';
import { schema } from '../../shared/model/schema';
import type { ParaProps, StyleDef, Styles } from '../../shared/model/types';

import { applyStyle } from './apply';

/**
 * Changing styles themselves, as the gallery's right-click menu and the
 * Styles pane do: updating one to match the selection, renaming it, and
 * showing or hiding it in the gallery.
 */

/** Deep equality for formatting values, whatever order their keys are in. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => same(left[key], right[key]));
}

/**
 * What a style has to set for its formatting to be `target` over `base`:
 * the settings that differ, and switches the base has on turned off.
 */
function beyond<T extends object>(target: T, base: T): T {
  const out: Record<string, unknown> = {};
  const over = target as Record<string, unknown>;
  const under = base as Record<string, unknown>;
  for (const [key, value] of Object.entries(over)) if (!same(value, under[key])) out[key] = value;
  for (const [key, value] of Object.entries(under))
    if (!(key in over) && value === true) out[key] = false;
  return out as T;
}

/** The linked paragraph style a character half stands for, or the style itself. */
export function owner(styles: Styles, id: string): StyleDef | undefined {
  const style = styles.byId[id];
  if (style?.type === 'character' && style.link) {
    const paragraph = styles.byId[style.link];
    if (paragraph?.type === 'paragraph') return paragraph;
  }
  return style;
}

/** Styles with a style changed, and its linked character half given the same run. */
export function withStyle(styles: Styles, next: StyleDef): Styles {
  const byId = { ...styles.byId, [next.id]: next };
  const half = next.link ? styles.byId[next.link] : undefined;
  if (next.type === 'paragraph' && half?.type === 'character')
    byId[half.id] = { ...half, run: next.run ?? {} };
  return { ...styles, byId };
}

/** The marks at the start of the selection, which Word reads its formatting from. */
function startMarks(state: EditorState): readonly Mark[] {
  const { $from, empty, from, to } = state.selection;
  if (empty) return state.storedMarks ?? $from.marks();
  const found: (readonly Mark[])[] = [];
  state.doc.nodesBetween(from, to, (node) => {
    if (node.isText && !found.length) found.push(node.marks);
    return !found.length;
  });
  return found[0] ?? $from.marks();
}

/** Takes off the paragraphs' and runs' direct formatting that the updated styles now give. */
function dropMatched(state: EditorState, styles: Styles, tr: Transaction) {
  for (const { node, pos } of selectedParagraphs(state)) {
    const resolved = resolveParagraphStyle(styles, String(node.attrs.style));
    const direct = node.attrs.props as ParaProps;
    const kept = Object.fromEntries(
      Object.entries(direct).filter(
        ([key, value]) => !same(value, (resolved.para as Record<string, unknown>)[key]),
      ),
    );
    tr.setNodeMarkup(pos, undefined, { ...node.attrs, props: kept });
    node.descendants((child, offset) => {
      if (!child.isText) return true;
      const from = pos + 1 + offset;
      const run = mergeRun(
        resolved.run,
        resolveCharacterStyle(styles, characterStyle(child.marks)),
      );
      for (const mark of child.marks) {
        if (!FORMAT_MARKS.includes(mark.type) || mark.type === schema.marks.char_style) continue;
        const given = directRun([mark]) as Record<string, unknown>;
        const matched = Object.entries(given).every(([key, value]) =>
          same(value, (run as Record<string, unknown>)[key]),
        );
        if (matched) tr.removeMark(from, from + child.nodeSize, mark);
      }
      return false;
    });
  }
}

/**
 * Update to Match Selection: the style takes on the formatting at the start
 * of the selection, the selection takes the style, and the direct
 * formatting the style now gives comes off.
 */
export function updateToMatch(id: string): Command {
  return (state, dispatch) => {
    const { styles } = docAttrs(state.doc);
    const style = owner(styles, id);
    if (!style || (style.type !== 'paragraph' && style.type !== 'character')) return false;
    if (!dispatch) return true;
    dispatch(restyle(state, withStyle(styles, matched(state, styles, style)), style.id));
    return true;
  };
}

/** The first paragraph the selection touches; Select All's starts outside any. */
export function startParagraph(state: EditorState): PMNode {
  return selectedParagraphs(state)[0]?.node ?? state.selection.$from.parent;
}

/** The formatting at the start of the selection: the paragraph's, and the text's over it. */
export function selectionFormat(state: EditorState, styles: Styles) {
  const paragraph = startParagraph(state);
  const marks = startMarks(state);
  const current = resolveParagraphStyle(styles, String(paragraph.attrs.style));
  const text = mergeRun(resolveCharacterStyle(styles, characterStyle(marks)), directRun(marks));
  return {
    para: mergePara(current.para, paragraph.attrs.props as ParaProps),
    run: mergeRun(current.run, text),
    text,
  };
}

/** A style given the formatting at the selection, over what it is based on. */
export function matched(state: EditorState, styles: Styles, style: StyleDef): StyleDef {
  const format = selectionFormat(state, styles);
  if (style.type === 'character')
    return { ...style, run: beyond(format.text, resolveCharacterStyle(styles, style.basedOn)) };
  const base = style.basedOn ? resolveParagraphStyle(styles, style.basedOn) : styles.defaults;
  return { ...style, para: beyond(format.para, base.para), run: beyond(format.run, base.run) };
}

/**
 * Puts new styles in the document and a style on the selection, taking
 * off the direct formatting that the style now gives.
 */
export function restyle(state: EditorState, styles: Styles, id: string): Transaction {
  const tr = state.tr.setDocAttribute('styles', styles);
  applyStyle(id)(state.apply(tr), (applied) => {
    for (const step of applied.steps) tr.step(step);
    if (applied.storedMarksSet) tr.setStoredMarks(applied.storedMarks);
  });
  dropMatched(state.apply(tr), styles, tr);
  return tr.scrollIntoView();
}

/** Why a new style name can't be used, or null when it can. */
export function nameProblem(styles: Styles, id: string, name: string): string | null {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return 'Please enter a name for the style.';
  const taken = Object.values(styles.byId).some(
    (style) => style.id !== id && displayName(style).toLowerCase() === wanted,
  );
  return taken ? 'That style name already exists or is reserved for a built-in style.' : null;
}

/** Renames a style, and its linked character half after it, as Word does. */
export function renameStyle(id: string, name: string): Command {
  return (state, dispatch) => {
    const { styles } = docAttrs(state.doc);
    const style = owner(styles, id);
    if (!style || nameProblem(styles, style.id, name)) return false;
    if (!dispatch) return true;
    const byId = { ...styles.byId, [style.id]: { ...style, name: name.trim() } };
    const half = style.link ? styles.byId[style.link] : undefined;
    if (half?.type === 'character') byId[half.id] = { ...half, name: `${name.trim()} Char` };
    dispatch(state.tr.setDocAttribute('styles', { ...styles, byId }));
    return true;
  };
}

/** Adds a style to the Styles gallery, or takes it off, leaving the style itself. */
export function setInGallery(id: string, quick: boolean): Command {
  return (state, dispatch) => {
    const { styles } = docAttrs(state.doc);
    const style = owner(styles, id);
    if (!style || Boolean(style.quick) === quick) return false;
    dispatch?.(
      state.tr.setDocAttribute('styles', {
        ...styles,
        byId: { ...styles.byId, [style.id]: { ...style, quick } },
      }),
    );
    return true;
  };
}

/**
 * Deletes a style the user made, as Word does: its text goes back to
 * Normal (or loses the character style), and styles based on it or
 * following it take what it was based on, or Normal.
 */
export function deleteStyle(id: string): Command {
  return (state, dispatch) => {
    const { styles } = docAttrs(state.doc);
    const style = owner(styles, id);
    if (!style?.custom) return false;
    if (!dispatch) return true;
    const gone = new Set([style.id, ...(style.link ? [style.link] : [])]);
    const byId: Record<string, StyleDef> = {};
    for (const other of Object.values(styles.byId)) {
      if (gone.has(other.id)) continue;
      const next = { ...other };
      if (next.basedOn && gone.has(next.basedOn)) {
        if (style.basedOn) next.basedOn = style.basedOn;
        else delete next.basedOn;
      }
      if (next.next && gone.has(next.next)) next.next = 'Normal';
      byId[next.id] = next;
    }
    const tr = state.tr.setDocAttribute('styles', { ...styles, byId });
    const mark = schema.marks.char_style;
    state.doc.descendants((node, pos) => {
      if (node.type === schema.nodes.paragraph && gone.has(String(node.attrs.style)))
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, style: 'Normal' });
      const used = mark.isInSet(node.marks);
      if (node.isText && used && gone.has(String(used.attrs.id)))
        tr.removeMark(pos, pos + node.nodeSize, mark);
      return true;
    });
    dispatch(tr);
    return true;
  };
}
