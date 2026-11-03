/** Counts for the status bar, taken from what the note says rather than its markup. */

export interface NoteStats {
  words: number;
  characters: number;
  minutes: number;
}

const WORDS_PER_MINUTE = 220;
const BYTE_ORDER_MARK = new RegExp('^\\uFEFF');
const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;

/**
 * Chinese, Japanese and Thai aren't written with spaces, so there each letter
 * counts as a word, as Obsidian's own count treats them; everything else counts
 * in runs of letters and digits.
 */
const WORD =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]|[\p{L}\p{M}\p{N}]+(?:['’_-][\p{L}\p{M}\p{N}]+)*/gu;

export function noteStats(text: string): NoteStats {
  const body = text.replace(BYTE_ORDER_MARK, '').replace(FRONTMATTER, '');
  const words = body.match(WORD)?.length ?? 0;
  return {
    words,
    characters: body.length,
    minutes: words ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : 0,
  };
}

const counting = new Intl.NumberFormat();

export const count = (value: number, one: string, many = `${one}s`) =>
  `${counting.format(value)} ${value === 1 ? one : many}`;
