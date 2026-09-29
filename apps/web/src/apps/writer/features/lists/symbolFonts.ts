/**
 * Word keeps a bullet drawn from the Symbol or Wingdings font as the
 * font's own code moved into Unicode's private use area (U+F0B7 for
 * Symbol's bullet). Browsers have neither font, so such a bullet is
 * shown as the Unicode character it stands for, in the text's font.
 */

const SYMBOL: Record<number, string> = {
  0xb7: '•',
  0xa7: '♣',
  0xa8: '♦',
  0xa9: '♥',
  0xaa: '♠',
  0xae: '→',
  0xde: '⇒',
  0xe0: '◊',
  0x2d: '−',
  0xb0: '°',
};

const WINGDINGS: Record<number, string> = {
  0x6c: '●',
  0x6e: '■',
  0x6f: '□',
  0x71: '❑',
  0x75: '◆',
  0x76: '❖',
  0x9f: '•',
  0xa1: '○',
  0xa7: '▪',
  0xa8: '◻',
  0xab: '★',
  0xd8: '➢',
  0xe8: '➔',
  0xef: '⇦',
  0xf0: '⇨',
  0xfb: '✗',
  0xfc: '✓',
  0xfe: '☑',
};

const TABLES: Record<string, Record<number, string>> = {
  symbol: SYMBOL,
  wingdings: WINGDINGS,
};

/**
 * `text` as it can be drawn: private-use characters of a symbol font
 * mapped to Unicode, and whether the font is still needed to draw it.
 */
export function symbolText(
  text: string,
  font: string | undefined,
): { text: string; font: boolean } {
  const table = font ? TABLES[font.trim().toLowerCase()] : undefined;
  if (!table) return { text, font: true };
  let mapped = false;
  const out = Array.from(text, (char) => {
    const code = char.codePointAt(0) ?? 0;
    // Word also accepts the font's code itself, unshifted.
    const found = table[code >= 0xf000 && code <= 0xf0ff ? code - 0xf000 : code];
    if (found === undefined) return char;
    mapped = true;
    return found;
  }).join('');
  return { text: out, font: !mapped };
}
