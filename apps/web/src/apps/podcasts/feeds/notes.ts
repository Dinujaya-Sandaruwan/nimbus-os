/**
 * Show notes are HTML written by strangers, so they are never put on the
 * page as HTML. They are read into this small tree of safe pieces (text,
 * web links, emphasis, paragraphs and lists), with timestamps like 12:34
 * picked out so they can seek the episode.
 */

export type Note =
  | { kind: 'text'; text: string }
  | { kind: 'time'; text: string; seconds: number }
  | { kind: 'break' }
  | { kind: 'link'; href: string; children: Note[] }
  | { kind: Tag; children: Note[] };

/** Formatting kept from the HTML: emphasis, paragraphs, lists, quotes, headings. */
export type Tag = 'strong' | 'em' | 'p' | 'ul' | 'ol' | 'li' | 'quote' | 'heading';

const TAGS: Record<string, Tag> = {
  P: 'p',
  DIV: 'p',
  SECTION: 'p',
  UL: 'ul',
  OL: 'ol',
  LI: 'li',
  BLOCKQUOTE: 'quote',
  H1: 'heading',
  H2: 'heading',
  H3: 'heading',
  H4: 'heading',
  H5: 'heading',
  H6: 'heading',
  B: 'strong',
  STRONG: 'strong',
  I: 'em',
  EM: 'em',
};

/** Tags whose content is never shown. */
const DROPPED = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'HEAD']);

const PIECES = /(\bhttps?:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?])|(\b(?:\d{1,2}:)?\d{1,2}:[0-5]\d\b)/g;

/** Seconds in "1:02:03" or "12:34". */
function timestamp(value: string): number {
  return value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

/** Splits text into plain runs, timestamps and (outside links) web addresses. */
function textNotes(value: string, inLink: boolean): Note[] {
  const notes: Note[] = [];
  let last = 0;
  for (const match of value.matchAll(PIECES)) {
    const [whole, url, time] = match;
    if (url && inLink) continue;
    if (match.index > last) notes.push({ kind: 'text', text: value.slice(last, match.index) });
    if (url) notes.push({ kind: 'link', href: url, children: [{ kind: 'text', text: url }] });
    else if (time) notes.push({ kind: 'time', text: time, seconds: timestamp(time) });
    last = match.index + whole.length;
  }
  if (last < value.length) notes.push({ kind: 'text', text: value.slice(last) });
  return notes;
}

function safeHref(href: string | null): string | null {
  if (!href) return null;
  try {
    const url = new URL(href);
    return url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:'
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function walk(node: Node, inLink: boolean): Note[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const value = (node.textContent ?? '').replace(/\s+/g, ' ');
    return value.trim() || value === ' ' ? textNotes(value, inLink) : [];
  }
  if (!(node instanceof Element) || DROPPED.has(node.tagName)) return [];
  const tag = node.tagName;
  if (tag === 'BR') return [{ kind: 'break' }];
  if (tag === 'A') {
    const href = safeHref(node.getAttribute('href'));
    const inner = kids(node, true);
    if (!href) return inner;
    // A timestamp written as a link to the episode page still seeks.
    const words = inner.filter((n) => n.kind !== 'text' || n.text.trim());
    if (words.length === 1 && words[0]?.kind === 'time') return words;
    return [{ kind: 'link', href, children: inner }];
  }
  const kind = TAGS[tag];
  const inner = kids(node, inLink);
  if (!kind) return inner;
  if (!inner.length) return [];
  return [{ kind, children: inner }];
}

function kids(el: Node, inLink: boolean): Note[] {
  return Array.from(el.childNodes).flatMap((c) => walk(c, inLink));
}

/** Plain-text notes: blank lines become paragraphs, single newlines breaks. */
function fromPlainText(value: string): Note[] {
  return value
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => ({
      kind: 'p' as const,
      children: paragraph
        .split('\n')
        .flatMap((line, i) => [
          ...(i ? [{ kind: 'break' as const }] : []),
          ...textNotes(line.trim(), false),
        ]),
    }));
}

/** Reads show notes (HTML or plain text) into safe pieces. */
export function readNotes(source: string): Note[] {
  if (!/<[a-z][\s\S]*>/i.test(source)) return fromPlainText(source);
  const doc = new DOMParser().parseFromString(source, 'text/html');
  return kids(doc.body, false);
}

/** Every web address the notes link to, in order, without repeats. */
export function linksIn(notes: Note[]): string[] {
  const found = new Set<string>();
  const visit = (list: Note[]) => {
    for (const note of list) {
      if (note.kind === 'link') found.add(note.href);
      if ('children' in note) visit(note.children);
    }
  };
  visit(notes);
  return [...found];
}
