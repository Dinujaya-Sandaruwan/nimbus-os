import { InputRule, inputRules, undoInputRule } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import type { EditorState, Plugin, Transaction } from 'prosemirror-state';

import { applyList, numOf } from '../../shared/editor/lists';
import { bulletLevels, numberLevels } from '../../shared/model/numbering';
import type { NumFormat, NumLevel } from '../../shared/model/types';

/**
 * AutoFormat As You Type for lists: a paragraph begun with `* `, `- ` or
 * `> `, or with a number or letter and `.` or `)` then a space, becomes a
 * list item, as it does in Word. Backspace straight after gives the typed
 * text back.
 */

const BULLETS: Record<string, string> = { '*': '•', '-': '–', '>': '➢' };

const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };

function romanValue(text: string): number {
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    const value = ROMAN[text[i] ?? ''] ?? 0;
    const next = ROMAN[text[i + 1] ?? ''] ?? 0;
    total += value < next ? -value : value;
  }
  return total;
}

/**
 * The format and first number a typed marker such as `3`, `c`, `iv` or
 * `B` starts, or null when it is none Word knows. A lone `i` is roman.
 */
export function markerNumber(marker: string): { format: NumFormat; start: number } | null {
  if (/^\d{1,3}$/.test(marker)) {
    const start = Number(marker);
    return start > 0 ? { format: 'decimal', start } : null;
  }
  const lower = marker.toLowerCase();
  const upper = marker !== lower;
  if (marker !== (upper ? marker.toUpperCase() : lower)) return null;
  if (/^[ivxlcdm]+$/.test(lower) && (lower.length > 1 || lower === 'i')) {
    const start = romanValue(lower);
    return start > 0 ? { format: upper ? 'upperRoman' : 'lowerRoman', start } : null;
  }
  if (/^[a-z]$/.test(lower)) {
    return { format: upper ? 'upperLetter' : 'lowerLetter', start: lower.charCodeAt(0) - 96 };
  }
  return null;
}

/** The levels a typed start begins a list with, or null for plain text. */
export function typedLevels(typed: string): NumLevel[] | null {
  const bullet = BULLETS[typed];
  if (bullet) {
    const levels = bulletLevels();
    const [first] = levels;
    if (first) levels[0] = { ...first, text: bullet };
    return levels;
  }
  const match = /^(\w+)([.)])$/.exec(typed);
  const number = match?.[1] ? markerNumber(match[1]) : null;
  if (!match?.[2] || !number) return null;
  const levels = numberLevels(number.format, match[2]);
  const [first] = levels;
  if (first) levels[0] = { ...first, start: number.start };
  return levels;
}

/** Takes the typed start away and puts the paragraph in its list. */
function startList(state: EditorState, match: RegExpMatchArray, start: number, end: number) {
  const { $from } = state.selection;
  const levels = match[1] ? typedLevels(match[1]) : null;
  if (!levels || numOf($from.parent) || $from.parent.type.name !== 'paragraph') return null;
  const tr = state.tr.delete(start, end);
  const listed: Transaction[] = [];
  if (!applyList(levels)(state.apply(tr), (next) => listed.push(next))) return null;
  for (const step of listed.flatMap((next) => next.steps)) tr.step(step);
  return tr;
}

// The typed start, then the space that triggers it, at the paragraph's start.
const LIST_START = new InputRule(/^([*\->]|\w{1,4}[.)]) $/, startList);

/** The list AutoFormat rules, and Backspace to take one back. */
export function listAutoFormat(): Plugin[] {
  return [inputRules({ rules: [LIST_START] }), keymap({ Backspace: undoInputRule })];
}
