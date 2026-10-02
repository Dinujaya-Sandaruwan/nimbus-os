import { cellRange, type CellRef } from '../../shared/model/address';
import { getCell, hasContent } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import type { Workbook } from '../../shared/model/workbook';

import { displayText, type CellWrite } from './cells';
import { runPart, runProgram, type Program } from './flashParts';
import { learnProgram, type FlashExample } from './flashSynth';
import { currentRegion } from './region';

/** What Excel says when Flash Fill finds no pattern to follow. */
export const FLASH_FILL_MESSAGE =
  "Flash Fill looked at all the data next to your selection and didn't see a pattern for filling in values for you. To use Flash Fill, enter a couple of examples of the output you'd like to see, keep the active cell in the column you want filled in, and click the Flash Fill button again.";

export type FlashFillResult =
  | {
      ok: true;
      /** The cells filled, as text. */
      writes: CellWrite[];
      program: Program;
      /** For the status bar: "Flash Fill Changed Cells: N". */
      message: string;
    }
  | { ok: false; message: string };

/** Whether more of the example's target comes from its row than from constant text. */
function copiesMost(program: Program, example: FlashExample): boolean {
  let copied = 0;
  for (const part of program)
    if (part.type === 'extract') copied += runPart(part, example.row)?.length ?? 0;
  return copied * 2 > example.target.length;
}

interface Row {
  row: number;
  sources: string[];
  target: string;
}

/**
 * Data > Flash Fill (Ctrl+E) with `active` in the column to fill: the
 * filled cells of that column, inside the data around it, are examples
 * of what to make from the other columns on their rows. Flash Fill finds
 * the simplest way to make them all and fills the column's empty cells
 * on rows that have data, leaving any it can't make blank. A first row
 * that doesn't fit (a heading) is left out of the examples.
 */
export function flashFill(workbook: Workbook, sheet: Sheet, active: CellRef): FlashFillResult {
  const fail = { ok: false, message: FLASH_FILL_MESSAGE } as const;
  const region = currentRegion(sheet, cellRange(active.row, active.col));
  const sourceCols: number[] = [];
  for (let col = region.left; col <= region.right; col++)
    if (col !== active.col) sourceCols.push(col);
  if (!sourceCols.length) return fail;

  const rows: Row[] = [];
  for (let row = region.top; row <= region.bottom; row++)
    rows.push({
      row,
      sources: sourceCols.map((col) => displayText(workbook, sheet, row, col)),
      target: displayText(workbook, sheet, row, active.col),
    });
  const examples = rows.filter((row) => row.target !== '');
  const empty = rows.filter(
    (row) =>
      !hasContent(getCell(sheet, row.row, active.col)) && row.sources.some((text) => text !== ''),
  );
  if (!examples.length || !empty.length) return fail;

  const toExample = (row: Row): FlashExample => ({ row: row.sources, target: row.target });
  let program = learnProgram(examples.map(toExample));
  if (!program && examples.length > 1 && examples[0]?.row === region.top) {
    // Without the heading, a program must still copy most of its text from the
    // row, or a lone example that has nothing to do with it would fit.
    const rest = examples.slice(1).map(toExample);
    const learnt = learnProgram(rest);
    if (learnt && rest.every((example) => copiesMost(learnt, example))) program = learnt;
  }
  if (!program) return fail;

  const writes: CellWrite[] = [];
  for (const row of empty) {
    const text = runProgram(program, row.sources);
    if (text) writes.push({ row: row.row, col: active.col, input: text });
  }
  if (!writes.length) return fail;
  return {
    ok: true,
    writes,
    program,
    message: `Flash Fill Changed Cells: ${String(writes.length)}`,
  };
}
