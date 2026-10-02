import { getValue } from '../../shared/model/cells';
import { styleIdAt } from '../../shared/model/styleAt';
import {
  getStyle,
  type CellStyle,
  type Color,
  type HorizontalAlign,
  type Underline,
  type VerticalAlign,
} from '../../shared/model/styles';
import { changeDecimals } from '../../shared/format/numberGroup';
import type { StylePatch } from '../../shared/store/tx';
import { activeSheetOf, type Sheets, type SheetsStore } from '../../shared/store/store';

/** Excel's font size list. */
export const FONT_SIZES: readonly number[] = [
  8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72,
];

/** The style of the active cell, which the ribbon's buttons show. */
export function activeStyle(state: Sheets): Readonly<CellStyle> {
  const sheet = activeSheetOf(state);
  const { row, col } = state.selection.active;
  return getStyle(state.engine.workbook.styles, styleIdAt(sheet, row, col));
}

/** Changes the formatting of every selected cell, as one undoable step named `label`. */
export function formatCells(store: SheetsStore, label: string, patch: StylePatch): void {
  const { transact, activeSheet, selection } = store.getState();
  transact(label, (tx) => tx.patchStyle(activeSheet, selection.ranges, patch));
}

type Toggle = 'bold' | 'italic' | 'strike';

const TOGGLE_LABELS: Record<Toggle, string> = {
  bold: 'Bold',
  italic: 'Italic',
  strike: 'Strikethrough',
};

/** Bold, Italic or Strikethrough: on for every cell unless the active cell has it already. */
export function toggleFont(store: SheetsStore, key: Toggle): void {
  const on = !activeStyle(store.getState())[key];
  formatCells(store, TOGGLE_LABELS[key], { [key]: on });
}

/** Underline in a style, or off when the active cell has that one already. */
export function toggleUnderline(store: SheetsStore, kind: Exclude<Underline, 'none'>): void {
  const current = activeStyle(store.getState()).underline;
  formatCells(store, 'Underline', { underline: current === kind ? 'none' : kind });
}

/** A size Excel accepts, 1 to 409 points in half points; null for anything else. */
export function parseFontSize(text: string): number | null {
  const size = Number(text.trim());
  if (!text.trim() || !Number.isFinite(size) || size < 1 || size > 409) return null;
  return Math.round(size * 2) / 2;
}

/** The next size on the list above (+1) or below (-1) each cell's own. */
export function stepFontSize(size: number, delta: 1 | -1): number {
  if (delta > 0) return FONT_SIZES.find((each) => each > size) ?? Math.min(409, size + 10);
  return FONT_SIZES.findLast((each) => each < size) ?? Math.max(1, size - 1);
}

/** Increase or Decrease Font Size. */
export function growFont(store: SheetsStore, delta: 1 | -1): void {
  formatCells(store, delta > 0 ? 'Increase Font Size' : 'Decrease Font Size', (style) => ({
    fontSize: stepFontSize(style.fontSize, delta),
  }));
}

export function setFontColor(store: SheetsStore, color: Color | null): void {
  formatCells(store, 'Font Color', { fontColor: color });
}

/** Fills the cells with a colour, or takes their fill away with null. */
export function setFillColor(store: SheetsStore, color: Color | null): void {
  formatCells(store, 'Fill Color', { fill: color === null ? null : { pattern: 'solid', color } });
}

/**
 * Left, Center or Right: each turns off again (back to General, which
 * aligns by type) when the active cell already has it.
 */
export function toggleAlign(store: SheetsStore, align: HorizontalAlign): void {
  const current = activeStyle(store.getState()).hAlign;
  const next = current === align ? 'general' : align;
  // Indents only go with left, right and distributed alignment.
  const indents = next === 'left' || next === 'right' || next === 'distributed';
  formatCells(store, 'Alignment', indents ? { hAlign: next } : { hAlign: next, indent: 0 });
}

/** Top, Middle or Bottom; Bottom is where cells sit by default, so the others turn back to it. */
export function toggleVerticalAlign(store: SheetsStore, align: VerticalAlign): void {
  const current = activeStyle(store.getState()).vAlign;
  formatCells(store, 'Alignment', { vAlign: current === align ? 'bottom' : align });
}

export function toggleWrap(store: SheetsStore): void {
  formatCells(store, 'Wrap Text', { wrap: !activeStyle(store.getState()).wrap });
}

/** Excel's deepest indent. */
export const MAX_INDENT = 250;

/**
 * Increase (+1) or Decrease (-1) Indent. Indenting text that isn't left,
 * right or distributed aligns it left, as Excel does.
 */
export function indent(store: SheetsStore, delta: 1 | -1): void {
  formatCells(store, delta > 0 ? 'Increase Indent' : 'Decrease Indent', (style) => {
    const level = Math.min(MAX_INDENT, Math.max(0, style.indent + delta));
    const keeps =
      style.hAlign === 'left' || style.hAlign === 'right' || style.hAlign === 'distributed';
    if (delta < 0) return { indent: level };
    return keeps ? { indent: level } : { indent: level, hAlign: 'left' };
  });
}

/** Orientation's choices: degrees, or 255 for letters stacked one above another. */
export const ORIENTATIONS: readonly [rotation: number, label: string][] = [
  [45, 'Angle Counterclockwise'],
  [-45, 'Angle Clockwise'],
  [255, 'Vertical Text'],
  [90, 'Rotate Text Up'],
  [-90, 'Rotate Text Down'],
];

/** Turns the text to an orientation, or back to level when the active cell has it already. */
export function toggleRotation(store: SheetsStore, rotation: number): void {
  const current = activeStyle(store.getState()).rotation;
  formatCells(store, 'Orientation', { rotation: current === rotation ? 0 : rotation });
}

/** Gives every selected cell a number format code. */
export function setNumberFormat(store: SheetsStore, code: string): void {
  formatCells(store, 'Number Format', { numFmt: code });
}

/**
 * Increase or Decrease Decimal. Excel works the new code out from the
 * active cell, places counted from the value it shows when it's General,
 * and gives that code to every selected cell.
 */
export function stepDecimals(store: SheetsStore, delta: 1 | -1): void {
  const state = store.getState();
  const { row, col } = state.selection.active;
  const sample = getValue(activeSheetOf(state), row, col);
  const code = changeDecimals(activeStyle(state).numFmt, delta, sample);
  formatCells(store, delta > 0 ? 'Increase Decimal' : 'Decrease Decimal', { numFmt: code });
}
