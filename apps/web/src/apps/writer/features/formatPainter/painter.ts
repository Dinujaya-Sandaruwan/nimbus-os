import { keymap } from 'prosemirror-keymap';
import type { Mark, Node as PMNode, ResolvedPos } from 'prosemirror-model';
import {
  Plugin,
  PluginKey,
  type Command,
  type EditorState,
  type Transaction,
} from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

import { withCtrl } from '../../shared/editor/keys';
import { FORMAT_MARKS } from '../../shared/model/runs';
import { schema } from '../../shared/model/schema';

import './painter.css';

/**
 * Word's Format Painter: picks up the formatting at the selection and
 * brushes it onto the next text selected, or onto every selection until
 * Escape when started with a double-click. Ctrl+Shift+C and Ctrl+Shift+V
 * copy and paste formatting the same way without the brush.
 */

/** Formatting picked up: the character formatting, and the paragraph's when it was taken too. */
export interface PickedFormat {
  marks: readonly Mark[];
  para: { style: unknown; props: unknown; mark: unknown } | null;
}

export type PainterMode = 'once' | 'sticky';

interface PainterState {
  format: PickedFormat | null;
  mode: PainterMode | null;
}

const painterKey = new PluginKey<PainterState>('writerFormatPainter');

export const PAINTER_KEYS = { copy: 'Mod-Shift-c', paste: 'Mod-Shift-v' } as const;

const formatMarks = (marks: readonly Mark[]) =>
  marks.filter((mark) => FORMAT_MARKS.includes(mark.type));

/** The marks of the first character in the range, as Word picks up from the start of a selection. */
function firstMarks(doc: PMNode, from: number, to: number): readonly Mark[] | null {
  let marks: readonly Mark[] | null = null;
  doc.nodesBetween(from, to, (node) => {
    if (marks) return false;
    if (node.isInline) marks = node.marks;
    return !node.isInline;
  });
  return marks;
}

/** A selection takes its paragraph's formatting along when it is a cursor or ends a paragraph. */
function takesParagraph($from: ResolvedPos, $to: ResolvedPos, empty: boolean): boolean {
  if (empty || $from.parent !== $to.parent) return true;
  return $from.parentOffset === 0 && $to.parentOffset === $to.parent.content.size;
}

/** The formatting at the selection, for the painter or Ctrl+Shift+C. */
export function pickFormat(state: EditorState): PickedFormat {
  const { $from, $to, from, to, empty } = state.selection;
  const marks = empty
    ? (state.storedMarks ?? $from.marks())
    : (firstMarks(state.doc, from, to) ?? $from.marks());
  const parent = $from.parent;
  const para =
    parent.type === schema.nodes.paragraph && takesParagraph($from, $to, empty)
      ? {
          style: parent.attrs.style as unknown,
          props: parent.attrs.props as unknown,
          mark: parent.attrs.mark as unknown,
        }
      : null;
  return { marks: formatMarks(marks), para };
}

/** The word around a position: letters, digits and apostrophes, as Word takes a word. */
export function wordAt($pos: ResolvedPos): { from: number; to: number } | null {
  const parent = $pos.parent;
  // One character a position, so offsets in the text are offsets in the paragraph.
  const text = parent.textBetween(0, parent.content.size, undefined, '￼');
  const isWord = (char: string | undefined) => !!char && /[\p{L}\p{N}_'’]/u.test(char);
  let start = $pos.parentOffset;
  let end = start;
  while (isWord(text[start - 1])) start--;
  while (isWord(text[end])) end++;
  if (start === end) return null;
  const base = $pos.start();
  return { from: base + start, to: base + end };
}

/** Brushes the format onto a range, and onto its paragraphs when the paragraph's was taken. */
export function applyFormat(
  tr: Transaction,
  format: PickedFormat,
  from: number,
  to: number,
): Transaction {
  if (from < to) {
    for (const type of FORMAT_MARKS) tr.removeMark(from, to, type);
    for (const mark of format.marks) tr.addMark(from, to, mark);
  }
  const { para } = format;
  if (para)
    tr.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type !== schema.nodes.paragraph) return true;
      tr.setNodeMarkup(pos, undefined, { ...(node.attrs as Record<string, unknown>), ...para });
      return false;
    });
  return tr;
}

/** Paints the selection, or the word at the cursor, with the format. */
function paint(state: EditorState, format: PickedFormat): Transaction {
  const tr = state.tr;
  const { from, to, empty, $from } = state.selection;
  const range = empty ? wordAt($from) : { from, to };
  if (range) applyFormat(tr, format, range.from, range.to);
  else {
    applyFormat(tr, format, from, to);
    tr.setStoredMarks(format.marks);
  }
  return tr;
}

export const painterState = (state: EditorState): PainterState =>
  painterKey.getState(state) ?? { format: null, mode: null };

/** Whether the painter's brush is out, and how. */
export const painterMode = (state: EditorState) => painterState(state).mode;

const setPainter = (tr: Transaction, next: PainterState) => tr.setMeta(painterKey, next);

/**
 * A click on the Format Painter: picks up the formatting at the selection
 * to paint once with, or puts the brush away when it is out.
 */
export const togglePainter: Command = (state, dispatch) => {
  const current = painterState(state);
  const next: PainterState = current.mode
    ? { ...current, mode: null }
    : { format: pickFormat(state), mode: 'once' };
  dispatch?.(setPainter(state.tr, next));
  return true;
};

/**
 * A double-click on the Format Painter: keeps the brush out for every
 * selection until Escape. Its two clicks have already been and gone.
 */
export const holdPainter: Command = (state, dispatch) => {
  const current = painterState(state);
  const format = current.mode ? current.format : pickFormat(state);
  dispatch?.(setPainter(state.tr, { format, mode: 'sticky' }));
  return true;
};

/** Escape: puts the brush away. */
export const stopPainter: Command = (state, dispatch) => {
  const current = painterState(state);
  if (!current.mode) return false;
  dispatch?.(setPainter(state.tr, { ...current, mode: null }));
  return true;
};

/** Ctrl+Shift+C: copies the formatting at the selection. */
export const copyFormat: Command = (state, dispatch) => {
  dispatch?.(setPainter(state.tr, { format: pickFormat(state), mode: null }));
  return true;
};

/** Ctrl+Shift+V: pastes the formatting copied onto the selection. */
export const pasteFormat: Command = (state, dispatch) => {
  const { format } = painterState(state);
  if (!format) return false;
  dispatch?.(paint(state, format).scrollIntoView());
  return true;
};

/** A selection made with the brush out: paints it, and puts a once-only brush away. */
export const paintSelection: Command = (state, dispatch) => {
  const { format, mode } = painterState(state);
  if (!format || !mode) return false;
  const tr = paint(state, format);
  if (mode === 'once') setPainter(tr, { format, mode: null });
  dispatch?.(tr);
  return true;
};

/** Ctrl+Shift+C and Ctrl+Shift+V. */
export const painterKeymap = (): Plugin =>
  keymap(withCtrl({ [PAINTER_KEYS.copy]: copyFormat, [PAINTER_KEYS.paste]: pasteFormat }));

/** Holds the painter's state and paints when a selection made with the brush out is let go. */
export function formatPainter(): Plugin {
  let pressed = false;
  return new Plugin<PainterState>({
    key: painterKey,
    state: {
      init: () => ({ format: null, mode: null }),
      apply: (tr, value) => (tr.getMeta(painterKey) as PainterState | undefined) ?? value,
    },
    props: {
      attributes: (state): Record<string, string> =>
        painterMode(state) ? { class: 'w-painting' } : {},
      handleKeyDown: (view, event) =>
        event.key === 'Escape' && stopPainter(view.state, view.dispatch),
      handleDOMEvents: {
        mousedown: (view) => {
          pressed = !!painterMode(view.state);
          return false;
        },
      },
    },
    view: (view: EditorView) => {
      // The mouse may be let go outside the page, so listen on the document.
      const up = () => {
        if (!pressed) return;
        pressed = false;
        // After ProseMirror has read the selection the mouse made.
        setTimeout(() => {
          if (!view.isDestroyed) paintSelection(view.state, view.dispatch);
        });
      };
      document.addEventListener('mouseup', up);
      return { destroy: () => document.removeEventListener('mouseup', up) };
    },
  });
}
