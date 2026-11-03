/**
 * What the keys do in a note's text, as pure changes: each takes the text and
 * selection, and says what to put where.
 */

export interface Selection {
  start: number;
  end: number;
}

/** Replace `from`..`to` with `text`, then select `select`. */
export interface Edit {
  from: number;
  to: number;
  text: string;
  select: Selection;
}

const lineStart = (text: string, at: number) => text.lastIndexOf('\n', at - 1) + 1;

function lineEnd(text: string, at: number): number {
  const end = text.indexOf('\n', at);
  return end === -1 ? text.length : end;
}

const LIST_ITEM = /^(\s*(?:>\s?)*)([-*+]|\d+[.)])(\s+)(\[[^\]]\]\s+)?/;
const QUOTE_ONLY = /^(\s*(?:>\s?)+)/;

/** Enter in a list or quote: carries the marker on, or ends the list if the item is empty. */
export function continueList(text: string, selection: Selection): Edit | null {
  if (selection.start !== selection.end) return null;
  const at = selection.start;
  const start = lineStart(text, at);
  const before = text.slice(start, at);
  const match = LIST_ITEM.exec(before);
  if (match) {
    const [whole, prefix = '', marker = '', gap = ' ', box] = match;
    if (before.length === whole.length && lineEnd(text, at) === at) {
      // An empty item: a second Enter ends the list. A blank line after it keeps what's typed
      // next from running on as part of the last item.
      const gapped = start >= 2 && text[start - 2] !== '\n';
      const after = gapped ? start + 1 : start;
      return {
        from: start,
        to: at,
        text: gapped ? '\n' : '',
        select: { start: after, end: after },
      };
    }
    const ordered = /^(\d+)([.)])$/.exec(marker);
    const next = ordered ? `${Number(ordered[1]) + 1}${ordered[2] ?? '.'}` : marker;
    const inserted = `\n${prefix}${next}${gap}${box ? '[ ] ' : ''}`;
    const caret = at + inserted.length;
    return { from: at, to: at, text: inserted, select: { start: caret, end: caret } };
  }
  const quote = QUOTE_ONLY.exec(before);
  if (quote) {
    const prefix = quote[1] ?? '';
    if (before.length === prefix.length && lineEnd(text, at) === at) {
      return { from: start, to: at, text: '', select: { start, end: start } };
    }
    const inserted = `\n${prefix}`;
    const caret = at + inserted.length;
    return { from: at, to: at, text: inserted, select: { start: caret, end: caret } };
  }
  return null;
}

const INDENT = '\t';

/** Tab or Shift-Tab: indents the selected lines, or adds a tab at the caret. */
export function indentLines(text: string, selection: Selection, outdent: boolean): Edit | null {
  const start = lineStart(text, selection.start);
  const singleCaret = selection.start === selection.end;
  const inList = LIST_ITEM.test(text.slice(start, lineEnd(text, selection.start)));
  if (singleCaret && !outdent && !inList) {
    const caret = selection.start + INDENT.length;
    return {
      from: selection.start,
      to: selection.start,
      text: INDENT,
      select: { start: caret, end: caret },
    };
  }
  // The newline that ends a selection isn't part of the last line it touches.
  const last = selection.end > selection.start && text[selection.end - 1] === '\n';
  const end = lineEnd(text, last ? selection.end - 1 : selection.end);
  const lines = text.slice(start, end).split('\n');
  let firstChange = 0;
  let total = 0;
  const changed = lines.map((line, index) => {
    if (!outdent) {
      if (index === 0) firstChange = INDENT.length;
      total += INDENT.length;
      return INDENT + line;
    }
    const removed = /^(\t| {1,4})/.exec(line)?.[0].length ?? 0;
    if (index === 0) firstChange = -removed;
    total -= removed;
    return line.slice(removed);
  });
  if (total === 0) return null;
  return {
    from: start,
    to: end,
    text: changed.join('\n'),
    select: {
      start: Math.max(start, selection.start + firstChange),
      end: Math.max(start, selection.end + total),
    },
  };
}

const starsAtStart = (text: string) => /^\*+/.exec(text)?.[0].length ?? 0;
const starsAtEnd = (text: string) => /\*+$/.exec(text)?.[0].length ?? 0;

/**
 * Cmd+B and Cmd+I: wraps the selection, or takes the wrapping back off. Bold and
 * italic are told apart by how many stars there are, whether or not they're
 * selected: one is italic, two bold, three both. So each comes and goes without
 * disturbing the other, and what's left selected is the text, without its stars.
 */
export function wrapSelection(text: string, selection: Selection, marker: '*' | '**'): Edit {
  const { start, end } = selection;
  const inner = text.slice(start, end);
  // Nothing but stars can't start and end with all of them: they share them out.
  const onlyStars = starsAtStart(inner) === inner.length;
  const innerLeft = onlyStars ? Math.floor(inner.length / 2) : starsAtStart(inner);
  const innerRight = onlyStars ? inner.length - innerLeft : starsAtEnd(inner);
  const outerLeft = starsAtEnd(text.slice(0, start));
  const outerRight = starsAtStart(text.slice(end));

  const left = innerLeft + outerLeft;
  const right = innerRight + outerRight;
  const level = Math.min(left, right);
  const isOn = marker === '**' ? level >= 2 : level % 2 === 1;
  const change = isOn ? -marker.length : marker.length;

  const body = inner.slice(innerLeft, inner.length - innerRight);
  const opening = left + change;
  const from = start - outerLeft;
  return {
    from,
    to: end + outerRight,
    text: '*'.repeat(opening) + body + '*'.repeat(right + change),
    select: { start: from + opening, end: from + opening + body.length },
  };
}

export interface LinkQuery {
  /** Where what's been typed after [[ starts. */
  from: number;
  query: string;
}

/** The [[link being typed at the caret, if there is one. */
export function linkQueryAt(text: string, caret: number): LinkQuery | null {
  const start = lineStart(text, caret);
  const before = text.slice(start, caret);
  const open = before.lastIndexOf('[[');
  if (open === -1) return null;
  const query = before.slice(open + 2);
  if (query.includes(']') || query.includes('|') || query.includes('#')) return null;
  return { from: start + open + 2, query };
}

/** Finishes a [[link being typed with a note's name. */
/**
 * A tag being typed. `from` is its `#`. In the same places the reader takes a tag; a
 * bare `#` opening a line is more likely a heading on its way.
 */
export function tagQueryAt(text: string, caret: number): LinkQuery | null {
  const start = lineStart(text, caret);
  const match = /(?:^|[\s([{,;])#([\p{L}\p{M}\p{N}_/-]*)$/u.exec(text.slice(start, caret));
  if (!match) return null;
  const query = match[1] ?? '';
  const from = caret - query.length - 1;
  return !query && from === start ? null : { from, query };
}

export interface HeadingQuery extends LinkQuery {
  /** The note the heading is in. Empty for the note being written. */
  target: string;
}

/** A heading being typed after `[[Note#`. `from` is where its text starts. */
export function linkHeadingQueryAt(text: string, caret: number): HeadingQuery | null {
  const start = lineStart(text, caret);
  const before = text.slice(start, caret);
  const open = before.lastIndexOf('[[');
  if (open === -1) return null;
  const inside = before.slice(open + 2);
  const hash = inside.indexOf('#');
  if (hash === -1 || /[\]|]/.test(inside)) return null;
  const query = inside.slice(hash + 1);
  // A block's id, or a heading under a heading: nothing to offer for those.
  if (query.startsWith('^') || query.includes('#')) return null;
  return { from: start + open + hash + 3, target: inside.slice(0, hash), query };
}

/** The second `[` of a link: closes it, unless closing brackets or a third `[` say otherwise. */
export function autoCloseLink(text: string, caret: number): Edit | null {
  if (text[caret - 1] !== '[' || text[caret - 2] === '[') return null;
  if (text.slice(caret, caret + 2) === ']]') return null;
  // A lone ] after the caret is the pair of the first [, as in "[|]": it's used up.
  const closing = text[caret] === ']' ? '[]' : '[]]';
  return { from: caret, to: caret, text: closing, select: { start: caret + 1, end: caret + 1 } };
}

/** A `]` typed in front of one that closes a link moves past it instead of doubling it. */
export function stepOverLinkClose(text: string, caret: number): Edit | null {
  if (text[caret] !== ']') return null;
  const before = text.slice(lineStart(text, caret), caret);
  const open = before.lastIndexOf('[[');
  if (open === -1 || before.slice(open).includes(']]')) return null;
  return { from: caret, to: caret, text: '', select: { start: caret + 1, end: caret + 1 } };
}

/** Backspace in `[[|]]`: takes the whole pair, as nothing has been written in it. */
export function removeEmptyLink(text: string, caret: number): Edit | null {
  if (text.slice(caret - 2, caret + 2) !== '[[]]') return null;
  return { from: caret - 2, to: caret + 2, text: '', select: { start: caret - 2, end: caret - 2 } };
}

export function completeLink(text: string, query: LinkQuery, caret: number, name: string): Edit {
  const closed = text.slice(caret, caret + 2) === ']]';
  const inserted = closed ? name : `${name}]]`;
  const end = query.from + name.length + 2;
  return {
    from: query.from,
    to: caret,
    text: inserted,
    select: { start: end, end },
  };
}

/** Cmd+K: makes the selection a link, leaving the caret where the rest gets typed. */
export function insertLink(text: string, selection: Selection): Edit {
  const { start, end } = selection;
  const inner = text.slice(start, end);
  const isAddress = /^https?:\/\/\S+$/.test(inner);
  const inserted = isAddress ? `[](${inner})` : `[${inner}]()`;
  const caret = isAddress || !inner ? start + 1 : start + inner.length + 3;
  return { from: start, to: end, text: inserted, select: { start: caret, end: caret } };
}

const TASK_LINE = /^(\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+)\[(.)\](\s.*|$)/;
const LIST_LINE = /^(\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+)(.*)$/;
const PLAIN_LINE = /^(\s*(?:>\s*)*)(.*)$/;

/** A line one step on: plain or a list item becomes a task, and a task is ticked or unticked. */
export function toggledTask(line: string): string {
  const task = TASK_LINE.exec(line);
  if (task) return `${task[1] ?? ''}[${task[2] === ' ' ? 'x' : ' '}]${task[3] ?? ''}`;
  const listed = LIST_LINE.exec(line);
  if (listed) return `${listed[1] ?? ''}[ ] ${listed[2] ?? ''}`;
  const plain = PLAIN_LINE.exec(line);
  return `${plain?.[1] ?? ''}- [ ] ${plain?.[2] ?? ''}`;
}
