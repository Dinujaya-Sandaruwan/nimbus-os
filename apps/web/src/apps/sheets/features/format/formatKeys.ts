import type { SheetsStore } from '../../shared/store/store';

import { applyBorders } from './borders';
import { setNumberFormat, toggleFont, toggleUnderline } from './cellFormat';
import { openFormatCells } from './cells/formatCells';

/** The shortcuts the ribbon's tips show. */
export const FORMAT_KEYS = {
  bold: 'Ctrl+B',
  italic: 'Ctrl+I',
  underline: 'Ctrl+U',
  strike: 'Ctrl+5',
} as const;

/** Ctrl+Shift with a digit row key: the formats Excel puts on its shifted symbols. */
const SHIFTED: Readonly<Record<string, (store: SheetsStore) => void>> = {
  Backquote: (store) => setNumberFormat(store, 'General'),
  Digit1: (store) => setNumberFormat(store, '#,##0.00'),
  Digit2: (store) => setNumberFormat(store, 'h:mm AM/PM'),
  Digit3: (store) => setNumberFormat(store, 'd-mmm-yy'),
  Digit4: (store) => setNumberFormat(store, '$#,##0.00_);($#,##0.00)'),
  Digit5: (store) => setNumberFormat(store, '0%'),
  Digit6: (store) => setNumberFormat(store, '0.00E+00'),
  Digit7: (store) => applyBorders(store, 'outside'),
  Minus: (store) => applyBorders(store, 'none'),
};

const PLAIN: Readonly<Record<string, (store: SheetsStore) => void>> = {
  Digit1: (store) => openFormatCells(store),
  KeyB: (store) => toggleFont(store, 'bold'),
  Digit2: (store) => toggleFont(store, 'bold'),
  KeyI: (store) => toggleFont(store, 'italic'),
  Digit3: (store) => toggleFont(store, 'italic'),
  KeyU: (store) => toggleUnderline(store, 'single'),
  Digit4: (store) => toggleUnderline(store, 'single'),
  Digit5: (store) => toggleFont(store, 'strike'),
};

/**
 * Excel's formatting keys on the grid: Ctrl+1 for Format Cells, Ctrl+B, I,
 * U and 5, and Ctrl+Shift with ~ ! @ # $ % ^ for number formats, & for an
 * outline and _ to take borders off. Keys are read by `code`, so they work
 * on any layout. True when the key was one of them.
 */
export function formatKeyDown(
  store: SheetsStore,
  event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; code: string },
): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || store.getState().edit) return false;
  const command = (event.shiftKey ? SHIFTED : PLAIN)[event.code];
  if (!command) return false;
  command(store);
  return true;
}
