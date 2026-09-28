import { chainCommands } from 'prosemirror-commands';
import type { Command, EditorState } from 'prosemirror-state';

import { setRun } from '../../shared/editor/format';
import { stepListLevel } from '../../shared/editor/lists';
import { selectedParagraphs, setPara, updatePara } from '../../shared/editor/paragraph';
import type { ParaProps } from '../../shared/model/types';

/** Indents step to the next half inch, Word's default tab stop. */
export const INDENT_STEP = 36;

/** The line spacings the Line and Paragraph Spacing menu offers. */
export const LINE_SPACINGS = [1, 1.15, 1.5, 2, 2.5, 3] as const;

/** Space Add Space Before (or After) Paragraph gives, and Ctrl+0 toggles. */
export const PARAGRAPH_SPACE = 12;

const EPSILON = 1e-6;

/** The next indent stop from `value`, rightwards or leftwards, never below 0. */
export function nextStop(value: number, direction: 1 | -1): number {
  const steps = value / INDENT_STEP;
  const next = direction > 0 ? Math.floor(steps + EPSILON) + 1 : Math.ceil(steps - EPSILON) - 1;
  return Math.max(0, next * INDENT_STEP);
}

/**
 * Increase Indent (Ctrl+M) and Decrease Indent (Ctrl+Shift+M). List items
 * move a list level instead, as they do in Word.
 */
export const stepIndent = (direction: 1 | -1): Command =>
  chainCommands(
    stepListLevel(direction),
    updatePara((para) => ({ indentLeft: nextStop(para.indentLeft ?? 0, direction) })),
  );

/**
 * Ctrl+T hangs the paragraph one stop further: the text moves right while
 * the first line stays put. Ctrl+Shift+T brings it back, no further than
 * the first line.
 */
export const stepHanging = (direction: 1 | -1): Command =>
  updatePara((para) => {
    const left = para.indentLeft ?? 0;
    const firstLine = left + (para.indentFirst ?? 0);
    const next = direction > 0 ? nextStop(left, 1) : Math.max(nextStop(left, -1), firstLine, 0);
    if (Math.abs(next - left) < EPSILON) return {};
    return { indentLeft: next, indentFirst: firstLine - next };
  });

/** Single, 1.5 and double spacing (Ctrl+1, Ctrl+5, Ctrl+2) and the menu's others. */
export const setLineSpacing = (line: number): Command => setPara({ line, lineRule: 'auto' });

export const isLineSpacing = (para: ParaProps, line: number): boolean =>
  (para.lineRule ?? 'auto') === 'auto' &&
  para.line !== undefined &&
  Math.abs(para.line - line) < 0.005;

/**
 * Whether Shading and Borders go on the paragraphs rather than the text:
 * at a cursor, or when the selection runs from the start of its first
 * paragraph to the end of its last, as selecting the paragraph mark does.
 */
export function wholeParagraphs(state: EditorState): boolean {
  const { from, to, empty } = state.selection;
  if (empty) return true;
  const paragraphs = selectedParagraphs(state);
  const first = paragraphs[0];
  const last = paragraphs.at(-1);
  if (!first || !last) return true;
  return from <= first.pos + 1 && to >= last.pos + last.node.nodeSize - 1;
}

/** Home ▸ Paragraph ▸ Shading; `auto` is No Color. */
export const setShading =
  (color: string): Command =>
  (state, dispatch, view) =>
    wholeParagraphs(state)
      ? setPara({ shading: color })(state, dispatch, view)
      : setRun({ shading: color === 'auto' ? null : color })(state, dispatch, view);

/** Add Space Before/After Paragraph when there is none, Remove it when there is. */
export const toggleSpace = (side: 'spaceBefore' | 'spaceAfter'): Command =>
  updatePara((para) => ({ [side]: (para[side] ?? 0) > 0 ? 0 : PARAGRAPH_SPACE }));
