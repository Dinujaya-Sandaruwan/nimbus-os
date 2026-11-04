/** Counts for the status bar, taken from what the note says rather than its markup. */
import { inlineMathClose } from '../../shared/markdown/inline';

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

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

function withoutInlineMath(line: string) {
  if (!line.includes('$')) return line;
  let kept = '';
  let from = 0;
  for (let at = line.indexOf('$'); at !== -1;) {
    const close = line[at - 1] === '\\' ? -1 : inlineMathClose(line, at);
    if (close === -1) {
      at = line.indexOf('$', at + 1);
    } else {
      kept += `${line.slice(from, at)} `;
      from = close + 1;
      at = line.indexOf('$', from);
    }
  }
  return kept + line.slice(from);
}

/**
 * The note without its code, diagrams and formulas, which are read as pictures and not words.
 * These follow the reader's rules: a fence left open runs to the end, a `$$` left open is text.
 */
function proseOf(body: string) {
  const lines = body.split('\n');
  const kept: string[] = [];
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at] ?? '';
    const fence = FENCE.exec(line)?.[1];
    if (fence) {
      const closes = new RegExp(`^ {0,3}${fence.charAt(0)}{${String(fence.length)},}\\s*$`);
      at++;
      while (at < lines.length && !closes.test(lines[at] ?? '')) at++;
      continue;
    }
    const trimmed = line.trim();
    if (trimmed.startsWith('$$')) {
      if (trimmed.length > 4 && trimmed.endsWith('$$')) continue;
      let end = at + 1;
      while (end < lines.length && !(lines[end] ?? '').trim().endsWith('$$')) end++;
      if (end < lines.length) {
        at = end;
        continue;
      }
    }
    kept.push(withoutInlineMath(line));
  }
  return kept.join('\n');
}

export function noteStats(text: string): NoteStats {
  const body = text.replace(BYTE_ORDER_MARK, '').replace(FRONTMATTER, '');
  const words = proseOf(body).match(WORD)?.length ?? 0;
  return {
    words,
    characters: body.length,
    minutes: words ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : 0,
  };
}

const counting = new Intl.NumberFormat();

export const count = (value: number, one: string, many = `${one}s`) =>
  `${counting.format(value)} ${value === 1 ? one : many}`;
