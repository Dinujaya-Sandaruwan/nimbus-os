import type { Command, EditorState } from 'prosemirror-state';

import { schema } from '../../shared/model/schema';

/** Characters to a row in the Symbol dialog's grid and recent symbols. */
export const COLUMNS = 16;

/** A named block of Unicode, as the Symbol dialog's Subset box lists them. */
export interface Subset {
  name: string;
  from: number;
  to: number;
}

export const SUBSETS: readonly Subset[] = [
  { name: 'Basic Latin', from: 0x20, to: 0x7e },
  { name: 'Latin-1 Supplement', from: 0xa0, to: 0xff },
  { name: 'Latin Extended-A', from: 0x100, to: 0x17f },
  { name: 'Latin Extended-B', from: 0x180, to: 0x24f },
  { name: 'IPA Extensions', from: 0x250, to: 0x2af },
  { name: 'Spacing Modifier Letters', from: 0x2b0, to: 0x2ff },
  { name: 'Greek and Coptic', from: 0x370, to: 0x3ff },
  { name: 'Cyrillic', from: 0x400, to: 0x4ff },
  { name: 'Hebrew', from: 0x5d0, to: 0x5ea },
  { name: 'Latin Extended Additional', from: 0x1e00, to: 0x1eff },
  { name: 'General Punctuation', from: 0x2010, to: 0x205e },
  { name: 'Superscripts and Subscripts', from: 0x2070, to: 0x209c },
  { name: 'Currency Symbols', from: 0x20a0, to: 0x20c0 },
  { name: 'Letterlike Symbols', from: 0x2100, to: 0x214f },
  { name: 'Number Forms', from: 0x2150, to: 0x218b },
  { name: 'Arrows', from: 0x2190, to: 0x21ff },
  { name: 'Mathematical Operators', from: 0x2200, to: 0x22ff },
  { name: 'Miscellaneous Technical', from: 0x2300, to: 0x23ff },
  { name: 'Enclosed Alphanumerics', from: 0x2460, to: 0x24ff },
  { name: 'Box Drawing', from: 0x2500, to: 0x257f },
  { name: 'Block Elements', from: 0x2580, to: 0x259f },
  { name: 'Geometric Shapes', from: 0x25a0, to: 0x25ff },
  { name: 'Miscellaneous Symbols', from: 0x2600, to: 0x26ff },
  { name: 'Dingbats', from: 0x2700, to: 0x27bf },
];

// Code points with nothing to draw: unassigned, controls, surrogates, private use.
const BLANK = /[\p{Cn}\p{Cc}\p{Cs}\p{Co}]/u;

/** Every character the Symbol dialog's grid shows, subset after subset. */
export const SYMBOLS: readonly number[] = SUBSETS.flatMap(({ from, to }) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i).filter(
    (code) => !BLANK.test(String.fromCodePoint(code)),
  ),
);

export function subsetOf(code: number): Subset | undefined {
  return SUBSETS.find((subset) => code >= subset.from && code <= subset.to);
}

/** A code point as Word shows it in Character code: at least four hex digits. */
export const hexCode = (code: number) => code.toString(16).toUpperCase().padStart(4, '0');

/** A typed character code, in hex with or without `U+`, as a code point. */
export function parseCode(text: string): number | null {
  const match = /^(?:U\+)?([0-9a-f]{1,6})$/i.exec(text.trim());
  if (!match?.[1]) return null;
  const code = parseInt(match[1], 16);
  return code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? code : null;
}

/** How a character shows in a cell: a combining mark on a dotted circle, as Word draws it. */
export function glyph(code: number): string {
  const char = String.fromCodePoint(code);
  return /\p{M}/u.test(char) ? `\u25CC${char}` : char;
}

/** The symbols Word's Symbol button offers before any have been used. */
export const DEFAULT_RECENT: readonly string[] = [
  '€', '£', '¥', '©', '®', '™', '±', '≠', '≤', '≥',
  '÷', '×', '∞', 'µ', 'α', 'β', 'π', 'Ω', '∑', '☺',
]; // prettier-ignore

export const RECENT_COUNT = 20;

/** The recent symbols with `symbol` moved to the front. */
export function withRecent(recent: readonly string[], symbol: string): string[] {
  return [symbol, ...recent.filter((item) => item !== symbol)].slice(0, RECENT_COUNT);
}

export interface SpecialCharacter {
  label: string;
  char: string;
  /** The ProseMirror key spec Writer types it with, when it has one. */
  keys?: string;
}

/** The Symbol dialog's Special Characters, in Word's order. */
export const SPECIAL_CHARACTERS: readonly SpecialCharacter[] = [
  { label: 'Em Dash', char: '—', keys: 'Mod-Alt--' },
  { label: 'En Dash', char: '–' },
  { label: 'Nonbreaking Hyphen', char: '‑', keys: 'Mod-Shift-_' },
  { label: 'Optional Hyphen', char: '­' },
  { label: 'Em Space', char: ' ' },
  { label: 'En Space', char: ' ' },
  { label: '1/4 Em Space', char: ' ' },
  { label: 'Nonbreaking Space', char: ' ', keys: 'Mod-Shift-Space' },
  { label: 'Copyright', char: '©', keys: 'Mod-Alt-c' },
  { label: 'Registered', char: '®', keys: 'Mod-Alt-r' },
  { label: 'Trademark', char: '™', keys: 'Mod-Alt-t' },
  { label: 'Section', char: '§' },
  { label: 'Paragraph', char: '¶' },
  { label: 'Ellipsis', char: '…', keys: 'Mod-Alt-.' },
  { label: 'Single Opening Quote', char: '‘' },
  { label: 'Single Closing Quote', char: '’' },
  { label: 'Double Opening Quote', char: '“' },
  { label: 'Double Closing Quote', char: '”' },
  { label: 'No-Width Optional Break', char: '​' },
  { label: 'No-Width Non Break', char: '⁠' },
];

/**
 * Types a symbol over the selection in the formatting there, or in
 * `font` when one was picked in the dialog, as Word sets Wingdings on a
 * Wingdings symbol.
 */
export function insertSymbol(symbol: string, font?: string): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    if (!$from.parent.inlineContent) return false;
    let marks = state.storedMarks ?? $from.marks();
    if (font) marks = schema.marks.font.create({ family: font }).addToSet(marks);
    dispatch?.(state.tr.replaceSelectionWith(schema.text(symbol, marks), false).scrollIntoView());
    return true;
  };
}

/** What Alt+X reads a non-text node before the cursor as. */
const OBJECT = '\uFFFC';

/**
 * Word's Alt+X: hex digits before the cursor (or selected) become the
 * character they code, and a character becomes its code, so either can
 * be typed.
 */
export const toggleCharacterCode: Command = (state: EditorState, dispatch) => {
  const { selection } = state;
  const { $from, to } = selection;
  if (!$from.parent.inlineContent || $from.parent !== selection.$to.parent) return false;
  // Six digits and a "U+" at most.
  const start = selection.empty ? Math.max($from.start(), to - 8) : $from.pos;
  const before = state.doc.textBetween(start, to, OBJECT, OBJECT);
  const digits = /(?:U\+)?[0-9a-f]{2,6}$/i.exec(before)?.[0];
  const code = digits === undefined ? null : parseCode(digits);
  let from: number, text: string;
  if (code !== null && code >= 0x20 && !BLANK.test(String.fromCodePoint(code))) {
    from = to - (digits?.length ?? 0);
    text = String.fromCodePoint(code);
  } else {
    const last = /.$/u.exec(before)?.[0];
    if (!last || last === OBJECT) return false;
    from = to - last.length;
    text = hexCode(last.codePointAt(0) ?? 0);
  }
  dispatch?.(state.tr.replaceWith(from, to, schema.text(text, $from.marks())).scrollIntoView());
  return true;
};
