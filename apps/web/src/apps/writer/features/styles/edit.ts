import type { Mark } from 'prosemirror-model';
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
function owner(styles: Styles, id: string): StyleDef | undefined {
  const style = styles.byId[id];
  if (style?.type === 'character' && style.link) {
    const paragraph = styles.byId[style.link];
    if (paragraph?.type === 'paragraph') return paragraph;
  }
  return style;
}

/** Styles with a style changed, and its linked character half given the same run. */
function withStyle(styles: Styles, next: StyleDef): Styles {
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
    const { $from } = state.selection;
    const marks = startMarks(state);
    const character = characterStyle(marks);
    let next: StyleDef;
    if (style.type === 'paragraph') {
      const paragraph = $from.parent;
      const current = resolveParagraphStyle(styles, String(paragraph.attrs.style));
      const para = mergePara(current.para, paragraph.attrs.props as ParaProps);
      const run = mergeRun(
        mergeRun(current.run, resolveCharacterStyle(styles, character)),
        directRun(marks),
      );
      const base = style.basedOn ? resolveParagraphStyle(styles, style.basedOn) : styles.defaults;
      next = { ...style, para: beyond(para, base.para), run: beyond(run, base.run) };
    } else {
      const run = mergeRun(resolveCharacterStyle(styles, character), directRun(marks));
      next = { ...style, run: beyond(run, resolveCharacterStyle(styles, style.basedOn)) };
    }
    const updated = withStyle(styles, next);
    const tr = state.tr.setDocAttribute('styles', updated);
    applyStyle(style.id)(state.apply(tr), (applied) => {
      for (const step of applied.steps) tr.step(step);
      if (applied.storedMarksSet) tr.setStoredMarks(applied.storedMarks);
    });
    dropMatched(state.apply(tr), updated, tr);
    dispatch(tr.scrollIntoView());
    return true;
  };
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
