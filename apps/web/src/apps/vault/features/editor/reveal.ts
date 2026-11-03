import { syntaxTree } from '@codemirror/language';
import { EditorState, StateEffect, StateField, type Transaction } from '@codemirror/state';
import { ViewPlugin, type EditorView } from '@codemirror/view';

export interface LineRange {
  from: number;
  to: number;
}

interface Reveal {
  /** What a selection touches, for blocks like tables that show as source or not at all. */
  lines: readonly LineRange[];
  /** Each end of a selection made from the keyboard, which opens up the markup it's in. */
  spots: readonly number[];
  /** Each end of any selection but a Find match, for what a click may open: an embed's source. */
  carets: readonly number[];
  /** The last selection was made with the mouse, and moving text under it would be a jump. */
  byMouse: boolean;
  /** The last selection is a match from Find, which shows only markup it's itself part of. */
  byFind: boolean;
  /** The selection as Find made it. */
  found: readonly LineRange[];
  /** The mouse is down: hold the layout still, or the click would land on moved text. */
  frozen: boolean;
}

export const setPointerDown = StateEffect.define<boolean>();

function linesTouched(state: EditorState): LineRange[] {
  const lines: LineRange[] = [];
  for (const range of state.selection.ranges) {
    const from = state.doc.lineAt(range.from).from;
    const to = state.doc.lineAt(range.to).to;
    const last = lines[lines.length - 1];
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else lines.push({ from, to });
  }
  return lines;
}

const sameLines = (a: readonly LineRange[], b: readonly LineRange[]) =>
  a.length === b.length &&
  a.every((line, i) => {
    const other = b[i];
    return other?.from === line.from && other.to === line.to;
  });

const NO_SPOTS: readonly number[] = [];

function spotsOf(state: EditorState): readonly number[] {
  return state.selection.ranges.flatMap((range) =>
    range.empty ? [range.head] : [range.anchor, range.head],
  );
}

const sameSpots = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((spot, i) => spot === b[i]);

function mapped(lines: readonly LineRange[], tr: Transaction): LineRange[] {
  return lines.map((line) => ({
    from: tr.changes.mapPos(line.from, -1),
    to: tr.changes.mapPos(line.to, 1),
  }));
}

/**
 * Which raw markup is showing. Nothing until the first selection or edit, so a note
 * opens fully rendered rather than with its first line unpacked. Keeps the same value
 * when nothing moved, so "did it change" is a cheap check.
 *
 * Markup in the text opens only at the caret: a span when the caret touches it, and a
 * marker at the start of a line (`# `, `- [ ] `) only when the caret is in the marker
 * itself, reached with Left from the start of the text (see `caretPastMarkers`). So
 * moving onto a heading or task pushes nothing sideways. A click opens nothing in the
 * text, as that would move the words under the mouse; the keys that follow do. Embeds
 * and blocks, such as tables, do open on a click, as there's no text to edit them by.
 */
export const revealField = StateField.define<Reveal>({
  create: () => ({
    lines: [],
    spots: NO_SPOTS,
    carets: NO_SPOTS,
    byMouse: false,
    byFind: false,
    found: [],
    frozen: false,
  }),
  update(value, tr) {
    let frozen = value.frozen;
    for (const effect of tr.effects) if (effect.is(setPointerDown)) frozen = effect.value;
    const moved = tr.docChanged || tr.selection !== undefined;
    const byMouse = moved ? tr.isUserEvent('select.pointer') : value.byMouse;
    const byFind = moved ? tr.isUserEvent('select.search') : value.byFind;
    if (frozen) {
      if (!tr.docChanged && value.frozen && byMouse === value.byMouse) return value;
      return {
        ...value,
        lines: tr.docChanged ? mapped(value.lines, tr) : value.lines,
        spots: tr.docChanged ? value.spots.map((spot) => tr.changes.mapPos(spot)) : value.spots,
        carets: tr.docChanged ? value.carets.map((spot) => tr.changes.mapPos(spot)) : value.carets,
        byMouse,
        byFind,
        frozen,
      };
    }
    if (!value.frozen && !moved) return value;
    const lines = linesTouched(tr.state);
    const carets = byFind ? NO_SPOTS : spotsOf(tr.state);
    const spots = byMouse ? NO_SPOTS : carets;
    return {
      lines: sameLines(lines, value.lines) ? value.lines : lines,
      spots: sameSpots(spots, value.spots) ? value.spots : spots,
      carets: sameSpots(carets, value.carets) ? value.carets : carets,
      byMouse,
      byFind,
      found: byFind ? tr.state.selection.ranges.map(({ from, to }) => ({ from, to })) : [],
      frozen: false,
    };
  },
});

export const revealedLines = (state: EditorState) => state.field(revealField).lines;

/** Whether a block at `from`..`to` should show as source: the selection touches its lines. */
export function isRevealed(state: EditorState, from: number, to: number): boolean {
  return revealedLines(state).some((line) => line.from <= to && line.to >= from);
}

/** Whether a Find match is what's on these lines, so a block can stay drawn if it can show it. */
export const isFinding = (state: EditorState) => state.field(revealField).byFind;

const overlapsFound = (reveal: Reveal, from: number, to: number) =>
  reveal.found.some((match) => match.from < to && match.to > from);

/** Whether an inline span at `from`..`to` shows its markup: the caret is on it. */
export function isSpanRevealed(state: EditorState, from: number, to: number): boolean {
  const reveal = state.field(revealField);
  return reveal.spots.some((spot) => from <= spot && spot <= to) || overlapsFound(reveal, from, to);
}

/** Whether a marker that starts a line shows: the caret is in it, not just past it. */
export function isMarkerRevealed(state: EditorState, from: number, to: number): boolean {
  const reveal = state.field(revealField);
  return reveal.spots.some((spot) => from <= spot && spot < to) || overlapsFound(reveal, from, to);
}

/** Whether an embed, which is no text to click into, shows its source: any caret on it. */
export function isEmbedRevealed(state: EditorState, from: number, to: number): boolean {
  const reveal = state.field(revealField);
  return (
    reveal.carets.some((spot) => from <= spot && spot <= to) || overlapsFound(reveal, from, to)
  );
}

/** The marker at the start of a line, once the syntax tree has said there is one there. */
const LEAD =
  /^\s*(?:>\s?)*(?:#{1,6}\s|[-*+]\s(?:\[.\]\s)?|\d+[.)]\s(?:\[.\]\s)?|\[\^[^\]\s]+\]:[ \t]*)?/;
const MARKERS = new Set(['HeaderMark', 'ListMark', 'QuoteMark', 'FootnoteMark']);

/** Where the text of a line starts, past a hidden marker. Null if it has no marker. */
export function textStart(state: EditorState, pos: number): number | null {
  const line = state.doc.lineAt(pos);
  const indent = /^\s*/.exec(line.text)?.[0].length ?? 0;
  const first = syntaxTree(state).resolveInner(line.from + indent, 1);
  if (!MARKERS.has(first.name)) return null;
  const lead = LEAD.exec(line.text)?.[0].length ?? 0;
  return lead > 0 ? line.from + lead : null;
}

/**
 * A caret arriving at the very start of a heading, list item or quote, by Up, Down, Home
 * or a click in the margin, goes to the start of its text. Otherwise it would either open
 * the marker, pushing the text sideways, or sit before a marker that isn't showing, where
 * typing would break it. From the start of the text, Left or Home goes on into the marker.
 */
export const caretPastMarkers = EditorState.transactionFilter.of((tr) => {
  if (tr.docChanged || !tr.selection || !tr.isUserEvent('select')) return tr;
  const range = tr.selection.main;
  if (tr.selection.ranges.length > 1 || !range.empty) return tr;
  const end = textStart(tr.startState, range.head);
  if (end === null || range.head >= end) return tr;
  const from = tr.startState.selection.main.head;
  if (from >= tr.startState.doc.lineAt(range.head).from && from <= end) return tr;
  return [tr, { selection: { anchor: end }, sequential: true }];
});

/** Only the markup a Find match is in, not the span around it. */
export function isPieceRevealed(
  state: EditorState,
  spanFrom: number,
  spanTo: number,
  from: number,
  to: number,
) {
  const reveal = state.field(revealField);
  return (
    reveal.spots.some((spot) => spanFrom <= spot && spot <= spanTo) ||
    overlapsFound(reveal, from, to)
  );
}

/**
 * Tells the field when the mouse goes down and comes up. Listening on the window
 * in the bubbling phase means CM's own mouseup, on the document, has placed the
 * caret by then, against the layout the user was looking at.
 */
export const pointerWatch = ViewPlugin.fromClass(
  class {
    down = false;
    constructor(readonly view: EditorView) {
      window.addEventListener('mouseup', this.up);
    }
    up = () => {
      if (!this.down) return;
      this.down = false;
      this.view.dispatch({ effects: setPointerDown.of(false) });
    };
    destroy() {
      window.removeEventListener('mouseup', this.up);
    }
  },
  {
    eventHandlers: {
      mousedown(event) {
        if (event.button !== 0) return;
        this.down = true;
        this.view.dispatch({ effects: setPointerDown.of(true) });
      },
    },
  },
);
