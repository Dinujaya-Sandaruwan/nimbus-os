import type { Node as PMNode } from 'prosemirror-model';
import { Selection, type Command, type EditorState } from 'prosemirror-state';

import { pageStarts } from '../../shared/editor/pages';
import { docAttrs } from '../../shared/model/document';
import { headingLevel } from '../../shared/model/resolve';
import type { ParaProps } from '../../shared/model/types';

/** What Go To can go to, as Word's "Go to what" lists it. */
export type GoToWhat =
  | 'page'
  | 'line'
  | 'bookmark'
  | 'comment'
  | 'footnote'
  | 'endnote'
  | 'field'
  | 'table'
  | 'graphic'
  | 'heading';

export interface GoToKind {
  id: GoToWhat;
  label: string;
  /** What the box beside the list asks for. */
  prompt: string;
  /**
   * How a name typed in the box works: a bookmark must be named, a
   * reviewer or field narrows Previous and Next to theirs. Other kinds take
   * a number.
   */
  named?: 'required' | 'filter';
  /** The first name in the box's list, which narrows nothing. */
  any?: string;
  /** A page or line holds the cursor; other targets are points in the text. */
  spans?: boolean;
}

const PAGE: GoToKind = { id: 'page', label: 'Page', prompt: 'Enter page number:', spans: true };

export const GO_TO_KINDS: readonly GoToKind[] = [
  PAGE,
  { id: 'line', label: 'Line', prompt: 'Enter line number:', spans: true },
  { id: 'bookmark', label: 'Bookmark', prompt: 'Enter bookmark name:', named: 'required' },
  {
    id: 'comment',
    label: 'Comment',
    prompt: "Enter reviewer's name:",
    named: 'filter',
    any: 'Any reviewer',
  },
  { id: 'footnote', label: 'Footnote', prompt: 'Enter footnote number:' },
  { id: 'endnote', label: 'Endnote', prompt: 'Enter endnote number:' },
  { id: 'field', label: 'Field', prompt: 'Enter field name:', named: 'filter', any: 'Any field' },
  { id: 'table', label: 'Table', prompt: 'Enter table number:' },
  { id: 'graphic', label: 'Graphic', prompt: 'Enter graphic number:' },
  { id: 'heading', label: 'Heading', prompt: 'Enter heading number:' },
];

export const goToKind = (what: GoToWhat): GoToKind =>
  GO_TO_KINDS.find((kind) => kind.id === what) ?? PAGE;

export const GO_TO_HINT =
  'Enter + and - to move relative to the current location. Example: +4 will move forward four items.';

/** Somewhere Go To can go: where, and the name it goes by for the named kinds. */
export interface GoToTarget {
  pos: number;
  name?: string;
}

/** Walks the document for the targets of a kind found in it. */
function nodeTargets(doc: PMNode, what: GoToWhat): GoToTarget[] {
  const { comments, styles } = docAttrs(doc);
  const targets: GoToTarget[] = [];
  const seen = new Set<string>();
  doc.descendants((node, pos) => {
    const type = node.type.name;
    if (what === 'bookmark' && type === 'bookmark')
      targets.push({ pos, name: String(node.attrs.name) });
    else if ((what === 'footnote' || what === 'endnote') && type === 'footnote') {
      if ((node.attrs.kind === 'end') === (what === 'endnote')) targets.push({ pos });
    } else if (what === 'field' && type === 'field')
      targets.push({ pos, name: String(node.attrs.type) });
    else if (what === 'table' && type === 'table') targets.push({ pos });
    else if (what === 'graphic' && type === 'image') targets.push({ pos });
    else if (what === 'heading' && type === 'paragraph') {
      const attrs = node.attrs as { style: string; props: ParaProps };
      if (headingLevel(styles, attrs.style, attrs.props)) targets.push({ pos });
    } else if (what === 'comment' && node.isText)
      for (const mark of node.marks) {
        if (mark.type.name !== 'comment') continue;
        const id = String(mark.attrs.id);
        if (seen.has(id)) continue;
        seen.add(id);
        targets.push({ pos, name: comments[id]?.author ?? '' });
      }
    return true;
  });
  return targets;
}

/**
 * Every target of a kind, in document order. Lines depend on how the view
 * draws the text, so they come from `lines`.
 */
export function goToTargets(
  state: EditorState,
  what: GoToWhat,
  lines: () => number[] = () => [],
): GoToTarget[] {
  if (what === 'page') return pageStarts(state).map(({ pos }) => ({ pos }));
  if (what === 'line') return lines().map((pos) => ({ pos }));
  return nodeTargets(state.doc, what);
}

/** The names the box lists for a named kind: its "any" first, then each once, sorted. */
export function goToNames(kind: GoToKind, targets: readonly GoToTarget[]): string[] {
  const names = [...new Set(targets.flatMap((target) => (target.name ? [target.name] : [])))];
  names.sort((a, b) => a.localeCompare(b));
  return kind.any ? [kind.any, ...names] : names;
}

/** Where the cursor lands for a target: the first place text can go at or after it. */
const landing = (doc: PMNode, pos: number) => Selection.near(doc.resolve(pos), 1);

/**
 * Where the cursor is among the targets, counting from 1. A page or line
 * holds the cursor, so it's the one it's in. Other targets are points: the
 * cursor is on one or, between two, half way (2.5 is past the second), so
 * Previous goes back to the heading above rather than the one before it.
 * 0 or 0.5 is before the first.
 */
export function currentTarget(
  state: EditorState,
  targets: readonly GoToTarget[],
  spans = false,
): number {
  const { head } = state.selection;
  const at = targets.map((target) => landing(state.doc, target.pos).from);
  const before = at.filter((pos) => pos < head).length;
  if (spans) return at.filter((pos) => pos <= head).length;
  return at.includes(head) ? before + 1 : before + 0.5;
}

/** A number typed in the box: an item's number, or with + or - a move from the current one. */
export function parseGoTo(text: string): { relative: boolean; value: number } | null {
  const match = /^\s*([+-]?)\s*(\d+)\s*$/.exec(text);
  if (!match) return null;
  const value = Number(match[2]);
  if (!match[1]) return { relative: false, value };
  return { relative: true, value: match[1] === '-' ? -value : value };
}

/**
 * Which of `count` targets to go to, from 0, or -1 for none, from the
 * cursor's `currentTarget`: `step` is Next (1) or Previous (-1) with the
 * box empty; otherwise the typed number says, and a number past either end
 * stops at it.
 */
export function pickTarget(count: number, current: number, text: string, step: 1 | -1): number {
  if (!count) return -1;
  const move = (by: number) => (by > 0 ? Math.floor(current) + by : Math.ceil(current) + by);
  if (!text.trim()) {
    const next = move(step);
    return next >= 1 && next <= count ? next - 1 : -1;
  }
  const typed = parseGoTo(text);
  if (!typed) return -1;
  const at = typed.relative ? move(typed.value) : typed.value;
  return Math.min(count, Math.max(1, at)) - 1;
}

/** The targets a name narrows to: those it names, or all for the kind's "any" or no name. */
export function namedTargets(
  kind: GoToKind,
  targets: readonly GoToTarget[],
  name: string,
): readonly GoToTarget[] {
  const wanted = name.trim().toLowerCase();
  if (!wanted || wanted === kind.any?.toLowerCase()) return targets;
  return targets.filter((target) => target.name?.toLowerCase() === wanted);
}

/** Puts the cursor at a target and shows it. */
export function goToTarget(target: GoToTarget): Command {
  return (state, dispatch) => {
    dispatch?.(state.tr.setSelection(landing(state.doc, target.pos)).scrollIntoView());
    return true;
  };
}
