import { rangeContains, type RangeRef } from './address';

/**
 * Review > Notes: a yellow note on a cell, marked by a red triangle in its
 * corner and shown on hovering it, or all the time once shown. Excel
 * called these comments until threaded comments took the name.
 */
export interface Note {
  row: number;
  col: number;
  /** Who wrote it, shown in bold above the text. */
  author: string;
  text: string;
  /** Shown all the time (Show/Hide Note), not only on hovering the cell. */
  visible?: boolean;
}

/** The note on a cell. */
export function noteAt(
  notes: readonly Note[] | undefined,
  row: number,
  col: number,
): Note | undefined {
  return notes?.find((note) => note.row === row && note.col === col);
}

/** `notes` less those on the cells of `ranges`; the same list when none is. */
export function withoutNotes(notes: Note[], ranges: readonly RangeRef[]): Note[] {
  const on = (note: Note) => ranges.some((range) => rangeContains(range, note.row, note.col));
  return notes.some(on) ? notes.filter((note) => !on(note)) : notes;
}

/** Notes in reading order, across each row and then down, as Next Note visits them. */
export function notesInOrder(notes: readonly Note[]): Note[] {
  return [...notes].sort((a, b) => a.row - b.row || a.col - b.col);
}
