import { StateEffect, StateField, type EditorState, type Transaction } from '@codemirror/state';
import { ViewPlugin, type EditorView } from '@codemirror/view';

export interface LineRange {
  from: number;
  to: number;
}

interface Reveal {
  lines: readonly LineRange[];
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

function mapped(lines: readonly LineRange[], tr: Transaction): LineRange[] {
  return lines.map((line) => ({
    from: tr.changes.mapPos(line.from, -1),
    to: tr.changes.mapPos(line.to, 1),
  }));
}

/**
 * The lines showing their raw markup. Empty until the first selection or edit,
 * so a note opens fully rendered rather than with its first line unpacked.
 * Keeps the same array when nothing moved, so "did it change" is a cheap check.
 */
export const revealField = StateField.define<Reveal>({
  create: () => ({ lines: [], frozen: false }),
  update(value, tr) {
    let frozen = value.frozen;
    for (const effect of tr.effects) if (effect.is(setPointerDown)) frozen = effect.value;
    if (frozen) {
      const lines = tr.docChanged ? mapped(value.lines, tr) : value.lines;
      return lines === value.lines && value.frozen ? value : { lines, frozen };
    }
    if (!value.frozen && !tr.docChanged && !tr.selection) return value;
    const next = linesTouched(tr.state);
    return { lines: sameLines(next, value.lines) ? value.lines : next, frozen: false };
  },
});

export const revealedLines = (state: EditorState) => state.field(revealField).lines;

/** Whether `from`..`to` touches a line showing its markup. */
export function isRevealed(state: EditorState, from: number, to: number): boolean {
  return revealedLines(state).some((line) => line.from <= to && line.to >= from);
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
