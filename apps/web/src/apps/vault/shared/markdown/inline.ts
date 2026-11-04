/**
 * Inline Markdown as Obsidian writes it: emphasis, code, links, [[wikilinks]],
 * ![[embeds]], #tags, ==highlights== and footnotes. It builds a tree, never
 * HTML, so a note can't inject anything into the page, and it scans by hand so
 * no note, however odd, can send a regular expression into a long backtrack.
 */
import { parseAttributes, pixels, safeStyle, type SafeStyle } from './html-attrs';

export interface NoteRef {
  /** The note or file named, without any heading or alias; empty for [[#heading]]. */
  target: string;
  heading: string | null;
  block: string | null;
  alias: string | null;
}

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'strong' | 'em' | 'strike' | 'mark'; children: Inline[] }
  | { type: 'code' | 'math'; text: string }
  | { type: 'link'; href: string; children: Inline[] }
  | { type: 'notelink'; ref: NoteRef; children: Inline[] }
  | { type: 'image'; src: string; alt: string; width: number | null; height: number | null }
  | { type: 'wikilink'; ref: NoteRef; raw: string }
  | { type: 'embed'; ref: NoteRef; raw: string }
  | { type: 'tag'; tag: string }
  | { type: 'footnote'; id: string }
  | { type: 'inlineFootnote'; children: Inline[] }
  /** One of a few tags of raw HTML within a line of text, with its style already checked. */
  | {
      type: 'htmlInline';
      tag: HtmlInlineTag;
      style?: SafeStyle;
      title?: string;
      children: Inline[];
    }
  | { type: 'break' };

export type HtmlInlineTag =
  | 'abbr'
  | 'b'
  | 'code'
  | 'del'
  | 'em'
  | 'i'
  | 'ins'
  | 'kbd'
  | 'mark'
  | 's'
  | 'small'
  | 'span'
  | 'strong'
  | 'sub'
  | 'sup'
  | 'u';

/** Only web and mail links are followed; anything else stays as written. */
export function safeHref(href: string): string | null {
  const trimmed = href.trim();
  return /^(https?:|mailto:)/i.test(trimmed) ? trimmed : null;
}

/** "note#heading|alias", as found between the brackets of a wikilink. */
export function parseRef(raw: string): NoteRef {
  const bar = raw.search(/\\?\|/);
  const destination = bar === -1 ? raw : raw.slice(0, bar);
  const alias =
    bar === -1
      ? null
      : raw
          .slice(bar)
          .replace(/^\\?\|/, '')
          .trim();
  const hash = destination.indexOf('#');
  const target = (hash === -1 ? destination : destination.slice(0, hash)).trim();
  const fragment = hash === -1 ? '' : destination.slice(hash + 1).trim();
  // [[note#a#b]] means heading b under heading a; the last one is what's linked.
  const last = fragment.split('#').pop()?.trim() ?? '';
  const block = last.startsWith('^') ? last.slice(1) : null;
  return {
    target,
    heading: block === null && last ? last : null,
    block,
    alias: alias === '' ? null : alias,
  };
}

/** A note named by an ordinary link: [text](Some%20Note.md#heading). */
function localRef(href: string): NoteRef {
  const hash = href.indexOf('#');
  const path = hash === -1 ? href : href.slice(0, hash);
  const fragment = hash === -1 ? '' : href.slice(hash + 1);
  const decode = (value: string) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };
  const decoded = decode(fragment).trim();
  const block = decoded.startsWith('^') ? decoded.slice(1) : null;
  return {
    target: decode(path).trim(),
    heading: block === null && decoded ? decoded : null,
    block,
    alias: null,
  };
}

/** An image's "alt|300x200" or "alt|300" size. */
export function imageSize(text: string): { width: number; height: number | null } | null {
  const match = /^(\d+)(?:x(\d+))?$/.exec(text.trim());
  if (!match) return null;
  return { width: Number(match[1]), height: match[2] ? Number(match[2]) : null };
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
};

const isSpace = (char: string | undefined) => char === undefined || /\s/.test(char);

/**
 * Where math opened by the $ at `open` closes, or -1 if that $ is only a dollar sign. On one
 * line, with no space just inside the marks and no digit straight after: "$5 and $6" is money.
 */
export function inlineMathClose(source: string, open: number): number {
  const next = source[open + 1];
  if (isSpace(next) || next === '$') return -1;
  const line = source.indexOf('\n', open);
  const stop = line === -1 ? source.length : line;
  let close = source.indexOf('$', open + 1);
  while (close !== -1 && close < stop && source[close - 1] === '\\') {
    close = source.indexOf('$', close + 1);
  }
  if (close === -1 || close >= stop) return -1;
  return isSpace(source[close - 1]) || /\d/.test(source[close + 1] ?? '') ? -1 : close;
}
const isWordChar = (char: string | undefined) =>
  char !== undefined && /[\p{L}\p{M}\p{N}]/u.test(char);
const isPunctuation = (char: string | undefined) =>
  char !== undefined && /[!-/:-@[-`{-~]/.test(char);

const TAG = /#([\p{L}\p{M}\p{N}_/-]+)/uy;
const URL_START = /https?:\/\/[^\s<>]+/y;
const ENTITY = /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/iy;
const MAX_DEPTH = 12;
const MAX_LINK_TEXT = 4000;

/** Trims the punctuation that ends a sentence, not a web address, off a bare URL. */
function trimUrl(url: string): string {
  let end = url.length;
  for (;;) {
    const char = url[end - 1];
    if (char && '.,;:!?\'"*_~'.includes(char)) {
      end--;
      continue;
    }
    if (char === ')' || char === ']') {
      const open = char === ')' ? '(' : '[';
      const body = url.slice(0, end);
      if (body.split(open).length < body.split(char).length) {
        end--;
        continue;
      }
    }
    return url.slice(0, end);
  }
}

/** Where a run of backticks at `start` closes, or -1. */
function codeEnd(source: string, start: number): { open: number; close: number } | null {
  let open = start;
  while (source[open] === '`') open++;
  const size = open - start;
  for (let at = source.indexOf('`', open); at !== -1; at = source.indexOf('`', at)) {
    let end = at;
    while (source[end] === '`') end++;
    if (end - at === size) return { open, close: at };
    at = end;
  }
  return null;
}

/**
 * Where the run closing `size` emphasis markers ends, or -1. Runs of the wrong
 * parity belong to emphasis nested inside, and code spans are stepped over.
 */
function findEmphasisClose(source: string, from: number, marker: string, size: number): number {
  for (let at = from; at < source.length; at++) {
    const char = source[at];
    if (char === '\\') {
      at++;
    } else if (char === '`') {
      const code = codeEnd(source, at);
      if (code) {
        let end = code.close;
        while (source[end] === '`') end++;
        at = end - 1;
      }
    } else if (char === marker) {
      let end = at;
      while (source[end] === marker) end++;
      const run = end - at;
      const closes =
        !isSpace(source[at - 1]) &&
        (marker !== '_' || !isWordChar(source[end])) &&
        (size === 1 ? run % 2 === 1 : run >= size);
      if (closes) return end;
      at = end - 1;
    }
  }
  return -1;
}

/** The bracket closing the "[" at `open`, stepping over nested ones and escapes. */
function closingBracket(source: string, open: number): number {
  let depth = 0;
  const limit = Math.min(source.length, open + MAX_LINK_TEXT);
  for (let at = open; at < limit; at++) {
    const char = source[at];
    if (char === '\\') at++;
    else if (char === '[') depth++;
    else if (char === ']' && --depth === 0) return at;
  }
  return -1;
}

/** The "(destination "title")" that follows a link's text, if it does. */
export function linkTarget(
  source: string,
  open: number,
): { href: string; end: number; hrefFrom: number; hrefTo: number } | null {
  if (source[open] !== '(') return null;
  let at = open + 1;
  while (source[at] === ' ') at++;
  let href: string;
  let hrefFrom = at;
  let hrefTo: number;
  if (source[at] === '<') {
    const close = source.indexOf('>', at);
    if (close === -1) return null;
    href = source.slice(at + 1, close);
    hrefFrom = at + 1;
    hrefTo = close;
    at = close + 1;
  } else {
    let depth = 0;
    const start = at;
    for (; at < source.length; at++) {
      const char = source[at];
      if (char === '\\') at++;
      else if (char === '(') depth++;
      else if (char === ')' && depth-- === 0) break;
      else if (char === ' ' || char === '\n') break;
    }
    href = source.slice(start, at);
    hrefTo = at;
  }
  while (source[at] === ' ') at++;
  const quote = source[at];
  if (quote === '"' || quote === "'") {
    const close = source.indexOf(quote, at + 1);
    if (close === -1) return null;
    at = close + 1;
    while (source[at] === ' ') at++;
  }
  return source[at] === ')' ? { href, end: at + 1, hrefFrom, hrefTo } : null;
}

const HTML_INLINE: Record<string, HtmlInlineTag> = {
  abbr: 'abbr',
  b: 'b',
  big: 'span',
  code: 'code',
  del: 'del',
  em: 'em',
  font: 'span',
  i: 'i',
  ins: 'ins',
  kbd: 'kbd',
  mark: 'mark',
  s: 's',
  small: 'small',
  span: 'span',
  strike: 's',
  strong: 'strong',
  sub: 'sub',
  sup: 'sup',
  u: 'u',
};

const HTML_TAG =
  /^(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z][a-zA-Z0-9-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)$/;

/** One written tag of raw HTML, read: what it is and how it asks to look. */
export interface HtmlTag {
  name: string;
  closing: boolean;
  /** Written as <tag/>, with nothing in it. */
  empty: boolean;
  attributes: Map<string, string>;
  /** The element it's drawn as, if it's one of those allowed. */
  tag: HtmlInlineTag | null;
  style: SafeStyle | undefined;
  title: string | undefined;
}

/** Reads what's between < and >. Null if that's no tag, as in "List<String>". */
export function readHtmlTag(inside: string): HtmlTag | null {
  const match = HTML_TAG.exec(inside);
  if (!match) return null;
  const name = (match[2] ?? '').toLowerCase();
  const attributes = parseAttributes(match[3] ?? '');
  let style = safeStyle(attributes.get('style'));
  if (name === 'font' && attributes.has('color')) {
    style = { ...safeStyle(`color:${attributes.get('color')}`), ...style };
  }
  if (name === 'big') style = { fontSize: 'larger', ...style };
  return {
    name,
    closing: !!match[1],
    empty: !!match[4],
    attributes,
    tag: HTML_INLINE[name] ?? null,
    style,
    title: attributes.get('title'),
  };
}

/** Where a tag's closing partner is; an unclosed tag runs to the end, as in a browser. */
export function closingTag(
  source: string,
  name: string,
  from: number,
): { start: number; next: number } {
  const tags = new RegExp(`<(/?)${name}(?:\\s[^<>]*)?>`, 'gi');
  tags.lastIndex = from;
  let open = 1;
  for (let match = tags.exec(source); match; match = tags.exec(source)) {
    open += match[1] ? -1 : 1;
    if (open === 0) return { start: match.index, next: tags.lastIndex };
  }
  return { start: source.length, next: source.length };
}

/**
 * An allowed tag of raw HTML within a line, with what it holds. Null for anything
 * else, which then stays on the page as the text it is: "List<String>" for one.
 */
function htmlInline(
  source: string,
  start: number,
  end: number,
  depth: number,
): { node: Inline | null; next: number } | null {
  const read = readHtmlTag(source.slice(start + 1, end));
  if (!read) return null;
  const { name, closing, empty, attributes, tag, style, title } = read;
  if (name === 'img') {
    const written = attributes.get('src')?.trim() ?? '';
    const src = written.startsWith('//') ? `https:${written}` : written;
    const usable = /^https?:/i.test(src) || (src && !/^[a-z][a-z0-9+.-]*:/i.test(src));
    return {
      next: end + 1,
      node:
        usable && !closing
          ? {
              type: 'image',
              src,
              alt: attributes.get('alt') ?? '',
              width: pixels(attributes.get('width')),
              height: pixels(attributes.get('height')),
            }
          : null,
    };
  }
  if (!tag && name !== 'a') return null;
  // A stray closing tag or an empty one has nothing to show.
  if (closing || empty) return { node: null, next: end + 1 };

  const close = closingTag(source, name, end + 1);
  const children = parseInline(source.slice(end + 1, close.start), depth + 1);
  if (!tag) {
    const href = safeHref(attributes.get('href')?.trim() ?? '');
    return {
      next: close.next,
      node: href ? { type: 'link', href, children } : { type: 'htmlInline', tag: 'span', children },
    };
  }
  return {
    next: close.next,
    node: { type: 'htmlInline', tag, children, ...(style && { style }), ...(title && { title }) },
  };
}

export function parseInline(source: string, depth = 0): Inline[] {
  if (depth > MAX_DEPTH) return source ? [{ type: 'text', text: source }] : [];
  const result: Inline[] = [];
  let text = '';
  /** Markers already known not to close, so odd input stays close to linear. */
  const unclosed = new Set<string>();

  const flush = () => {
    if (text) result.push({ type: 'text', text });
    text = '';
  };
  const push = (node: Inline) => {
    flush();
    result.push(node);
  };

  let i = 0;
  while (i < source.length) {
    const char = source[i] ?? '';
    const next = source[i + 1];

    if (char === '\\' && (isPunctuation(next) || next === '\n')) {
      if (next === '\n') push({ type: 'break' });
      else text += next ?? '';
      i += 2;
      continue;
    }

    if (char === '\n') {
      text = text.replace(/ +$/, '');
      push({ type: 'break' });
      i++;
      while (source[i] === ' ' || source[i] === '\t') i++;
      continue;
    }

    if (char === '`') {
      const code = codeEnd(source, i);
      if (code) {
        let value = source.slice(code.open, code.close).replace(/\n/g, ' ');
        if (value.startsWith(' ') && value.endsWith(' ') && value.trim())
          value = value.slice(1, -1);
        push({ type: 'code', text: value });
        i = code.close + (code.open - i);
        continue;
      }
      while (source[i] === '`') {
        text += '`';
        i++;
      }
      continue;
    }

    if ((char === '!' && next === '[' && source[i + 2] === '[') || (char === '[' && next === '[')) {
      const embed = char === '!';
      const start = i + (embed ? 3 : 2);
      const close = source.indexOf(']]', start);
      const raw = close === -1 ? '' : source.slice(start, close);
      if (close !== -1 && raw.trim() && !raw.includes('\n')) {
        push({ type: embed ? 'embed' : 'wikilink', ref: parseRef(raw), raw });
        i = close + 2;
        continue;
      }
    }

    if (char === '!' && next === '[') {
      const close = closingBracket(source, i + 1);
      const target = close === -1 ? null : linkTarget(source, close + 1);
      if (target) {
        const label = source.slice(i + 2, close);
        const bar = label.lastIndexOf('|');
        const size = bar === -1 ? imageSize(label) : imageSize(label.slice(bar + 1));
        const alt = bar !== -1 && size ? label.slice(0, bar) : size ? '' : label;
        if (safeHref(target.href)) {
          push({
            type: 'image',
            src: target.href.trim(),
            alt,
            width: size?.width ?? null,
            height: size?.height ?? null,
          });
        } else {
          const ref = localRef(target.href);
          push({
            type: 'embed',
            ref: { ...ref, alias: size ? label.slice(bar + 1) : alt || null },
            raw: source.slice(i, target.end),
          });
        }
        i = target.end;
        continue;
      }
    }

    if (char === '[' && next === '^') {
      const close = source.indexOf(']', i);
      const id = close === -1 ? '' : source.slice(i + 2, close);
      if (id && !/\s/.test(id)) {
        push({ type: 'footnote', id });
        i = close + 1;
        continue;
      }
    }

    if (char === '[') {
      const close = closingBracket(source, i);
      const target = close === -1 ? null : linkTarget(source, close + 1);
      if (target) {
        const children = parseInline(source.slice(i + 1, close), depth + 1);
        const href = safeHref(target.href);
        if (href) push({ type: 'link', href, children });
        else if (/^[a-z][a-z0-9+.-]*:/i.test(target.href) || !target.href.trim()) {
          // Some other scheme: not safe to follow, so it reads as written.
          text += source.slice(i, target.end);
        } else push({ type: 'notelink', ref: localRef(target.href), children });
        i = target.end;
        continue;
      }
    }

    if (char === '^' && next === '[') {
      const close = closingBracket(source, i + 1);
      if (close !== -1) {
        push({
          type: 'inlineFootnote',
          children: parseInline(source.slice(i + 2, close), depth + 1),
        });
        i = close + 1;
        continue;
      }
    }

    if (char === '*' || char === '_') {
      let end = i;
      while (source[end] === char) end++;
      const run = end - i;
      const size = Math.min(run, 3);
      const opens = !isSpace(source[end]) && (char !== '_' || !isWordChar(source[i - 1]));
      const key = `${char}${size}`;
      if (opens && !unclosed.has(key)) {
        const close = findEmphasisClose(source, i + size, char, size);
        if (close !== -1) {
          const inner = parseInline(source.slice(i + size, close - size), depth + 1);
          if (size === 3) {
            push({ type: 'strong', children: [{ type: 'em', children: inner }] });
          } else {
            push({ type: size === 2 ? 'strong' : 'em', children: inner });
          }
          i = close;
          continue;
        }
        unclosed.add(key);
      }
      text += source.slice(i, end);
      i = end;
      continue;
    }

    if ((char === '~' && next === '~') || (char === '=' && next === '=')) {
      const marker = char + char;
      if (!isSpace(source[i + 2]) && !unclosed.has(marker)) {
        const close = source.indexOf(marker, i + 2);
        if (close !== -1 && !isSpace(source[close - 1])) {
          push({
            type: char === '~' ? 'strike' : 'mark',
            children: parseInline(source.slice(i + 2, close), depth + 1),
          });
          i = close + 2;
          continue;
        }
        if (close === -1) unclosed.add(marker);
      }
      text += marker;
      i += 2;
      continue;
    }

    if (char === '$') {
      const close = inlineMathClose(source, i);
      if (close !== -1) {
        push({ type: 'math', text: source.slice(i + 1, close) });
        i = close + 1;
        continue;
      }
    }

    if (char === '%' && next === '%') {
      const close = source.indexOf('%%', i + 2);
      if (close !== -1) {
        i = close + 2;
        continue;
      }
    }

    if (char === '#' && (isSpace(source[i - 1]) || '([{,;'.includes(source[i - 1] ?? ''))) {
      TAG.lastIndex = i;
      const match = TAG.exec(source);
      // A tag needs something besides digits, so "#2" in a sentence stays text.
      if (match && /[^\d/-]/.test(match[1] ?? '')) {
        push({ type: 'tag', tag: (match[1] ?? '').replace(/\/+$/, '') });
        i += match[0].length;
        continue;
      }
    }

    if (char === '<') {
      const close = source.indexOf('>', i);
      const inside = close === -1 ? '' : source.slice(i + 1, close);
      if (/^br\s*\/?$/i.test(inside)) {
        push({ type: 'break' });
        i = close + 1;
        continue;
      }
      if (source.startsWith('<!--', i)) {
        const end = source.indexOf('-->', i);
        if (end !== -1) {
          i = end + 3;
          continue;
        }
      }
      if (/^(https?:|mailto:)[^\s]*$/i.test(inside)) {
        push({ type: 'link', href: inside, children: [{ type: 'text', text: inside }] });
        i = close + 1;
        continue;
      }
      const html = close === -1 ? null : htmlInline(source, i, close, depth);
      if (html) {
        if (html.node) push(html.node);
        i = html.next;
        continue;
      }
    }

    if (char === 'h' && !isWordChar(source[i - 1])) {
      URL_START.lastIndex = i;
      const match = URL_START.exec(source);
      if (match) {
        const url = trimUrl(match[0]);
        push({ type: 'link', href: url, children: [{ type: 'text', text: url }] });
        i += url.length;
        continue;
      }
    }

    if (char === '&') {
      ENTITY.lastIndex = i;
      const match = ENTITY.exec(source);
      if (match) {
        const [whole, decimal, hex, name] = match;
        let value: string | undefined;
        const code = decimal ? Number(decimal) : hex ? parseInt(hex, 16) : null;
        if (code !== null && code > 0 && code <= 0x10ffff) value = String.fromCodePoint(code);
        else if (name) value = ENTITIES[name];
        if (value !== undefined) {
          text += value;
          i += whole.length;
          continue;
        }
      }
    }

    text += char;
    i++;
  }
  flush();
  return result;
}

/** What a run of inline nodes reads as, without any of its marks. */
export function plainText(nodes: readonly Inline[]): string {
  let out = '';
  for (const node of nodes) {
    switch (node.type) {
      case 'text':
      case 'code':
      case 'math':
        out += node.text;
        break;
      case 'strong':
      case 'em':
      case 'strike':
      case 'mark':
      case 'link':
      case 'notelink':
      case 'inlineFootnote':
      case 'htmlInline':
        out += plainText(node.children);
        break;
      case 'wikilink':
        out += node.ref.alias ?? (node.ref.target ? node.ref.target : (node.ref.heading ?? ''));
        break;
      case 'tag':
        out += `#${node.tag}`;
        break;
      case 'image':
        out += node.alt;
        break;
      case 'break':
        out += ' ';
        break;
      case 'embed':
      case 'footnote':
        break;
    }
  }
  return out;
}
