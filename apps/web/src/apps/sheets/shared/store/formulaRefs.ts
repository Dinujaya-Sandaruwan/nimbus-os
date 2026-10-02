import { tokenize } from '../engine/lexer';
import type { RangeRef } from '../model/address';
import { sheetByName, type Workbook } from '../model/workbook';

/**
 * The references in a formula being typed, each with the colour Excel
 * gives it: the same colour outlines the range on the grid and paints
 * the reference's text in the cell and the formula bar.
 */

/** Excel's reference colours, in the order it hands them out. */
export const REF_COLOURS = [
  '#3c78d8',
  '#e06666',
  '#8e63ce',
  '#38a169',
  '#b45f06',
  '#2f9fbf',
  '#c2378c',
] as const;

export interface FormulaRef {
  /** Where the reference sits in the text, its sheet prefix included. */
  start: number;
  end: number;
  color: string;
  /** The sheet it points into. */
  sheetId: number;
  range: RangeRef;
}

/**
 * The references of `text` that point at a sheet of the workbook, for an
 * edit on sheet `sheetId`. The same reference typed twice keeps one colour.
 * Empty when the text isn't a formula.
 */
export function formulaRefs(text: string, workbook: Workbook, sheetId: number): FormulaRef[] {
  if (!text.startsWith('=')) return [];
  const refs: FormulaRef[] = [];
  const colours = new Map<string, string>();
  for (const token of tokenize(text)) {
    if (token.kind !== 'ref' || !token.ref || token.sheetEnd !== undefined) continue;
    const target = token.sheet === undefined ? sheetId : sheetByName(workbook, token.sheet)?.id;
    if (target === undefined) continue;
    const { top, left, bottom, right } = token.ref;
    const key = `${String(target)}!${String(top)},${String(left)}:${String(bottom)},${String(right)}`;
    let color = colours.get(key);
    if (!color) {
      color = REF_COLOURS[colours.size % REF_COLOURS.length] ?? REF_COLOURS[0];
      colours.set(key, color);
    }
    refs.push({
      start: token.start,
      end: token.end,
      color,
      sheetId: target,
      range: { top, left, bottom, right },
    });
  }
  return refs;
}

/** A run of the text, coloured when it's a reference. */
export interface TextRun {
  text: string;
  color?: string;
}

/** The text cut into runs, the references coloured, for an editor to paint. */
export function colouredRuns(text: string, refs: readonly FormulaRef[]): TextRun[] {
  const runs: TextRun[] = [];
  let at = 0;
  for (const ref of refs) {
    if (ref.start > at) runs.push({ text: text.slice(at, ref.start) });
    runs.push({ text: text.slice(ref.start, ref.end), color: ref.color });
    at = ref.end;
  }
  if (at < text.length) runs.push({ text: text.slice(at) });
  return runs;
}
