import type { Mark, Node as PMNode, ResolvedPos } from 'prosemirror-model';
import type { Command, EditorState } from 'prosemirror-state';

import { docAttrs } from '../model/document';
import { mergeRun, resolveRun } from '../model/resolve';
import {
  characterStyle,
  commonRun,
  directRun,
  FORMAT_MARKS,
  patchMarks,
  runValue,
  type RunKey,
  type RunPatch,
} from '../model/runs';
import { schema } from '../model/schema';
import type { RunProps, Styles } from '../model/types';

/**
 * Character formatting of the selection: reading what it has for the
 * ribbon, and setting it as the Font group and Word's shortcuts do.
 */

const paragraphStyle = (parent: PMNode) =>
  parent.type === schema.nodes.paragraph ? String(parent.attrs.style) : undefined;

/** What a run with these marks inherits from its paragraph and character styles. */
function inheritedRun(styles: Styles, parent: PMNode, marks: readonly Mark[]): RunProps {
  return resolveRun(styles, paragraphStyle(parent), characterStyle(marks), {});
}

/** The formatting a run with these marks has, all layers applied. */
function effectiveRun(styles: Styles, parent: PMNode, marks: readonly Mark[]): RunProps {
  return mergeRun(inheritedRun(styles, parent, marks), directRun(marks));
}

/** The marks typing at the cursor gives, including an empty paragraph's mark. */
function cursorMarks(state: EditorState, $pos: ResolvedPos): readonly Mark[] {
  return state.storedMarks ?? $pos.marks();
}

/** The formatting of an empty paragraph's mark, which typing into it picks up. */
function paragraphMark(parent: PMNode): RunProps {
  const mark = parent.attrs.mark as RunProps | null | undefined;
  return parent.content.size === 0 && mark ? mark : {};
}

/** Calls `visit` with each piece of text in the selection and its paragraph. */
function eachRun(
  state: EditorState,
  visit: (node: PMNode, from: number, to: number, parent: PMNode) => void,
) {
  for (const { $from, $to } of state.selection.ranges) {
    state.doc.nodesBetween($from.pos, $to.pos, (node, pos, parent) => {
      if (!node.isInline) return true;
      if (node.isText && parent)
        visit(node, Math.max(pos, $from.pos), Math.min(pos + node.nodeSize, $to.pos), parent);
      return false;
    });
  }
}

/**
 * The formatting the whole selection shares: properties that differ
 * between its runs are left out, so a mixed font shows an empty font box.
 */
export function selectionRun(state: EditorState): RunProps {
  const { styles } = docAttrs(state.doc);
  const { selection } = state;
  if (selection.empty) {
    const { $from } = selection;
    const marks = cursorMarks(state, $from);
    return mergeRun(effectiveRun(styles, $from.parent, marks), paragraphMark($from.parent));
  }
  const runs: RunProps[] = [];
  eachRun(state, (node, _from, _to, parent) => runs.push(effectiveRun(styles, parent, node.marks)));
  if (!runs.length) {
    const { $from } = selection;
    return effectiveRun(styles, $from.parent, $from.marks());
  }
  return commonRun(runs);
}

/**
 * Sets run formatting on the selection, each run getting the patch `fn`
 * gives for its own current formatting (so Grow Font grows every size).
 * At a cursor it sets the formatting typing will use.
 */
export function updateRun(fn: (run: RunProps) => RunPatch): Command {
  return (state, dispatch) => {
    const { styles } = docAttrs(state.doc);
    const { selection } = state;
    if (selection.empty) {
      const { $from } = selection;
      const marks = cursorMarks(state, $from);
      const current = mergeRun(
        effectiveRun(styles, $from.parent, marks),
        paragraphMark($from.parent),
      );
      const next = patchMarks(marks, fn(current), inheritedRun(styles, $from.parent, marks));
      dispatch?.(state.tr.setStoredMarks([...next]));
      return true;
    }
    const tr = state.tr;
    eachRun(state, (node, from, to, parent) => {
      const patch = fn(effectiveRun(styles, parent, node.marks));
      const next = patchMarks(node.marks, patch, inheritedRun(styles, parent, node.marks));
      for (const mark of node.marks) if (!mark.isInSet(next)) tr.removeMark(from, to, mark);
      for (const mark of next) if (!mark.isInSet(node.marks)) tr.addMark(from, to, mark);
    });
    // Empty paragraphs keep the formatting on their paragraph mark.
    for (const { $from, $to } of selection.ranges) {
      state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
        if (node.type !== schema.nodes.paragraph) return true;
        if (node.content.size > 0) return false;
        const inherited = inheritedRun(styles, node, []);
        const patch = fn(mergeRun(inherited, paragraphMark(node)));
        const mark = new Map(Object.entries((node.attrs.mark as RunProps | null) ?? {}));
        for (const key of Object.keys(patch) as RunKey[]) {
          const value = runValue(key, patch[key]) ?? (key === 'underline' ? 'none' : undefined);
          if (value === undefined || runValue(key, value) === runValue(key, inherited[key]))
            mark.delete(key);
          else mark.set(key, value);
        }
        tr.setNodeAttribute(pos, 'mark', mark.size ? Object.fromEntries(mark) : null);
        return false;
      });
    }
    if (!tr.docChanged) return false;
    dispatch?.(tr.scrollIntoView());
    return true;
  };
}

export const setRun = (patch: RunPatch): Command => updateRun(() => patch);

/**
 * Turns a property on for the selection, or off when all of it has it on,
 * as Bold and Italic do. `on` is the value for "on" (Double for Ctrl+Shift+D).
 */
export function toggleRun<K extends RunKey>(key: K, on: RunProps[K]): Command {
  return (state, dispatch, view) => {
    const current = runValue(key, selectionRun(state)[key]);
    const value = current === runValue(key, on) ? null : on;
    return setRun({ [key]: value })(state, dispatch, view);
  };
}

/**
 * Clear All Formatting: text keeps only its links, comments and revisions,
 * and its paragraphs go back to Normal.
 */
export const clearFormatting: Command = (state, dispatch) => {
  const { selection } = state;
  if (selection.empty) {
    const marks = cursorMarks(state, selection.$from).filter(
      (mark) => !FORMAT_MARKS.includes(mark.type),
    );
    const tr = state.tr.setStoredMarks(marks);
    const { $from } = selection;
    if ($from.parent.type === schema.nodes.paragraph)
      tr.setNodeMarkup($from.before(), undefined, {
        ...($from.parent.attrs as Record<string, unknown>),
        style: 'Normal',
        props: {},
        mark: null,
      });
    dispatch?.(tr);
    return true;
  }
  const tr = state.tr;
  for (const { $from, $to } of selection.ranges) {
    for (const type of FORMAT_MARKS) tr.removeMark($from.pos, $to.pos, type);
    state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
      if (node.type !== schema.nodes.paragraph) return true;
      tr.setNodeMarkup(pos, undefined, {
        ...(node.attrs as Record<string, unknown>),
        style: 'Normal',
        props: {},
        mark: null,
      });
      return false;
    });
  }
  dispatch?.(tr.scrollIntoView());
  return true;
};

/** Ctrl+Space: takes the direct character formatting off, leaving paragraphs as they are. */
export const clearCharacterFormatting: Command = (state, dispatch) => {
  const { selection } = state;
  if (selection.empty) {
    const marks = cursorMarks(state, selection.$from).filter(
      (mark) => !FORMAT_MARKS.includes(mark.type),
    );
    dispatch?.(state.tr.setStoredMarks(marks));
    return true;
  }
  const tr = state.tr;
  for (const { $from, $to } of selection.ranges)
    for (const type of FORMAT_MARKS) tr.removeMark($from.pos, $to.pos, type);
  dispatch?.(tr.scrollIntoView());
  return true;
};
