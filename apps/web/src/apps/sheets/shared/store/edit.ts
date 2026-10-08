import type { RangeRef } from '../model/address';

import type { NavKeys } from './navigate';
import type { SheetsStore } from './store';

/**
 * Excel's cell modes, shown at the left of the status bar. Enter: typing
 * into a cell replaced its contents, and the arrow keys commit and move.
 * Edit: F2 or a double-click opened the cell, and the arrow keys move the
 * caret. Point: writing a formula, the arrow keys or the mouse pick the
 * reference typed in.
 */
export type EditMode = 'enter' | 'edit' | 'point';

/** The reference Point mode is putting in a formula, as the mouse or arrows move it. */
export interface Pointing {
  /** Where the reference sits in the text, so moving it again replaces it. */
  start: number;
  end: number;
  /** The sheet pointed into, when it isn't the edited cell's. */
  sheetId: number;
  /** The cell the reference started from, which Shift extends from. */
  anchor: { row: number; col: number };
  range: RangeRef;
}

/** A cell being typed into: the text as it stands and where the caret is. */
export interface EditState {
  mode: EditMode;
  sheetId: number;
  row: number;
  col: number;
  /** The text being typed, a formula with its `=`. */
  text: string;
  selStart: number;
  selEnd: number;
  /** Where the typing goes: the cell itself or the formula bar. */
  where: 'cell' | 'bar';
  pointing: Pointing | null;
  /**
   * The function name picked in the list Formula AutoComplete shows; 0
   * when absent, null once Escape put the list away until the next key.
   */
  pick?: number | null;
}

/** What was typed, about to go in its cell, and how the key that ended it moves on. */
export interface Entry {
  sheetId: number;
  row: number;
  col: number;
  /** The text as it will go in, formulas' parentheses closed. */
  text: string;
  move: NavKeys | null;
  /** Ctrl+Enter, filling every selected cell. */
  fill: boolean;
}

/**
 * Looks at an entry before it goes in, as Data Validation does; false
 * holds it in the editor, the check having taken over (with a dialog).
 */
export type EntryCheck = (entry: Entry) => boolean;

/**
 * Follows up an entry once it is in its cell, as tables' AutoExpansion
 * and calculated columns do, in a step of its own so Undo takes it back
 * first. Not called for Ctrl+Enter fills.
 */
export type EntryFollower = (store: SheetsStore, entry: Omit<Entry, 'move' | 'fill'>) => void;
