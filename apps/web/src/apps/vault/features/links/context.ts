/** Picking the words to show around a link or a mention, and which of them to light up. */

export interface Span {
  from: number;
  to: number;
}

const WIKILINK = /\[\[([^\]|#^\n]*)[^\]\n]*\]\]/g;
const MARKDOWN_LINK = /\[[^\]\n]*\]\(<?([^)>\s#]*)[^)\n]*\)/g;

function comparable(target: string): string {
  let plain = target;
  try {
    plain = decodeURI(target);
  } catch {
    // A stray % isn't an escape: compare it as written.
  }
  return plain.trim().toLowerCase().replace(/^\.\//, '').replace(/\.md$/, '');
}

/** Where a line links to any of these targets, as they're written in its markup. */
export function linkSpans(line: string, targets: ReadonlySet<string>): Span[] {
  const wanted = new Set([...targets].map(comparable));
  const spans: Span[] = [];
  for (const pattern of [WIKILINK, MARKDOWN_LINK]) {
    for (const match of line.matchAll(pattern)) {
      if (wanted.has(comparable(match[1] ?? ''))) {
        spans.push({ from: match.index, to: match.index + match[0].length });
      }
    }
  }
  return spans.sort((a, b) => a.from - b.from);
}

const SHOWN = 140;
const LEAD_IN = 50;

/** The line cut down to what fits, keeping the first span in view with a little before it. */
export function excerpt(line: string, spans: readonly Span[]): { text: string; spans: Span[] } {
  const indent = line.length - line.trimStart().length;
  const end = line.trimEnd().length;
  let from = indent;
  let to = end;
  if (end - indent > SHOWN) {
    const first = spans[0]?.from ?? indent;
    from = Math.max(indent, first - LEAD_IN);
    // Start at a word rather than partway through one, unless there isn't a space near.
    const space = from > indent ? line.indexOf(' ', from) : -1;
    if (space !== -1 && space < first) from = space + 1;
    to = Math.min(end, from + SHOWN);
  }
  const before = from > indent ? '…' : '';
  return {
    text: before + line.slice(from, to) + (to < end ? '…' : ''),
    spans: spans
      .filter((span) => span.from < to && span.to > from)
      .map((span) => ({
        from: Math.max(span.from, from) - from + before.length,
        to: Math.min(span.to, to) - from + before.length,
      })),
  };
}

export interface Mention extends Span {
  line: number;
  /** The whole line it's on. */
  row: string;
}

const FRONTMATTER = /^---\n[\s\S]*?\n---[ \t]*(?:\n|$)/;
const FENCE = /^\s*(?:```|~~~)/;
/** Places a name doesn't count as a mention: already links, code, addresses and tags. */
const OFF_LIMITS =
  /\[\[[^\]\n]*\]\]|\[[^\]\n]*\]\([^)\n]*\)|`[^`\n]*`|https?:\/\/\S+|#[\p{L}\p{N}_/-]+/gu;

const escaped = (term: string) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Where a note says one of these names as a word of its own, without linking it.
 * The whole text is checked first as most notes don't have it, which keeps this
 * quick enough to run over a vault.
 */
export function findMentions(text: string, names: readonly string[]): Mention[] {
  const terms = names.filter((name) => name.trim().length > 1).map((name) => name.toLowerCase());
  const lower = text.toLowerCase();
  if (!terms.some((term) => lower.includes(term))) return [];

  const alternatives = [...terms].sort((a, b) => b.length - a.length).map(escaped);
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}_])`,
    'giu',
  );

  const mentions: Mention[] = [];
  const skip = FRONTMATTER.exec(text)?.[0].split('\n').length ?? 1;
  let fenced = false;
  text.split('\n').forEach((row, line) => {
    if (line < skip - 1) return;
    if (FENCE.test(row)) {
      fenced = !fenced;
      return;
    }
    if (fenced) return;
    const blocked = [...row.matchAll(OFF_LIMITS)].map((match) => ({
      from: match.index,
      to: match.index + match[0].length,
    }));
    for (const match of row.matchAll(pattern)) {
      const from = match.index;
      if (blocked.some((span) => from < span.to && from + match[0].length > span.from)) continue;
      mentions.push({ line, row, from, to: from + match[0].length });
    }
  });
  return mentions;
}
