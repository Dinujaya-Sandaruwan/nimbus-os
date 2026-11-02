import type { Node as PMNode } from 'prosemirror-model';

/** The Find and Replace dialog's More options, as Word names them. */
export interface FindOptions {
  matchCase: boolean;
  wholeWords: boolean;
  wildcards: boolean;
  prefix: boolean;
  suffix: boolean;
  ignorePunct: boolean;
  ignoreSpace: boolean;
}

export const FIND_DEFAULTS: FindOptions = {
  matchCase: false,
  wholeWords: false,
  wildcards: false,
  prefix: false,
  suffix: false,
  ignorePunct: false,
  ignoreSpace: false,
};

/** A found run of the document, with the text and wildcard groups found. */
export interface Match {
  from: number;
  to: number;
  text: string;
  groups: string[];
}

/**
 * Characters that stand for what isn't text, as Word's own text stores
 * them: `\r` ends a paragraph, `\v` is a line break, `\x0e` a column
 * break, `\x01` a picture, `\x02` a note mark and `\x13` a field.
 */
const PARAGRAPH = '\r';

const LEAVES: Record<string, (node: PMNode) => string> = {
  tab: () => '\t',
  hard_break: (node) => (node.attrs.kind === 'column' ? '\x0e' : '\v'),
  image: () => '\x01',
  footnote: () => '\x02',
  field: () => '\x13',
  bookmark: () => '',
};

/** The document as one string, with where each character starts and ends in it. */
export interface DocText {
  text: string;
  starts: number[];
  ends: number[];
}

/** Reads every paragraph's text in order, table cells' included, each ended by `\r`. */
export function docText(doc: PMNode): DocText {
  let text = '';
  const starts: number[] = [];
  const ends: number[] = [];
  const push = (chars: string, start: number) => {
    text += chars;
    for (let i = 0; i < chars.length; i++) {
      starts.push(start + i);
      ends.push(start + i + 1);
    }
  };
  doc.descendants((block, pos) => {
    if (!block.isTextblock) return true;
    const content = pos + 1;
    // A paragraph mark found ends where the next paragraph's text begins.
    if (text.endsWith(PARAGRAPH)) ends[ends.length - 1] = content;
    block.forEach((child, offset) => {
      const at = content + offset;
      if (child.isText) push(child.text ?? '', at);
      else push(LEAVES[child.type.name]?.(child) ?? '\x01', at);
    });
    text += PARAGRAPH;
    starts.push(content + block.content.size);
    ends.push(content + block.content.size);
    return false;
  });
  return { text, starts, ends };
}

/** Word's ^ codes, for text to find, as the pattern each stands for. */
const FIND_CODES: Record<string, string> = {
  p: '\\r',
  t: '\\t',
  l: '\\v',
  n: '\\x0e',
  g: '\\x01',
  f: '\\x02',
  e: '\\x02',
  d: '\\x13',
  '?': '[^\\r]',
  '#': '\\d',
  $: '\\p{L}',
  w: '[ \\t\\u00a0]+',
  s: '\\u00a0',
  '~': '\\u2011',
  '+': '\\u2014',
  '=': '\\u2013',
  '-': '\\u00ad',
  '^': '\\^',
};

// Only the syntax characters: under the u flag, escaping any other is an error.
const escape = (char: string) => char.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

const WORD_CHAR = '[\\p{L}\\p{N}_]';

/** One piece of a pattern, and whether it's a space or punctuation the options can pass over. */
interface Token {
  source: string;
  space?: boolean;
  punct?: boolean;
}

function plainTokens(query: string): Token[] {
  const tokens: Token[] = [];
  for (let i = 0; i < query.length; i++) {
    const char = query.charAt(i);
    const code = char === '^' ? query.charAt(i + 1) : '';
    if (code && FIND_CODES[code]) {
      tokens.push({ source: FIND_CODES[code] });
      i++;
    } else {
      tokens.push({
        source: escape(char),
        space: /[ \t\u00a0]/.test(char),
        punct: /\p{P}/u.test(char),
      });
    }
  }
  return tokens;
}

/** Word's wildcards: ? * @ {n,m} [set] [!set] < > ( ), and \ to find one of them. */
function wildcardSource(query: string): string {
  let out = '';
  for (let i = 0; i < query.length; i++) {
    const char = query.charAt(i);
    if (char === '\\') out += escape(query.charAt(++i));
    else if (char === '?') out += '[^\\r]';
    else if (char === '*') out += '[^\\r]*?';
    else if (char === '@') out += '+';
    else if (char === '<') out += `(?<!${WORD_CHAR})(?=${WORD_CHAR})`;
    else if (char === '>') out += `(?<=${WORD_CHAR})(?!${WORD_CHAR})`;
    else if (char === '(' || char === ')') out += char;
    else if (char === '{') {
      const end = query.indexOf('}', i);
      if (end < 0) throw new Error('unclosed count');
      out += query.slice(i, end + 1).replace(';', ',');
      i = end;
    } else if (char === '[') {
      const end = query.indexOf(']', i + 1);
      if (end < 0) throw new Error('unclosed set');
      const set = query.slice(i + 1, end);
      const not = set.startsWith('!');
      out += `[${not ? '^' : ''}${escape(not ? set.slice(1) : set)}]`;
      i = end;
    } else if (char === '^' && FIND_CODES[query.charAt(i + 1)]) {
      out += FIND_CODES[query.charAt(++i)] ?? '';
    } else out += escape(char);
  }
  return out;
}

/** The expression Find looks for, or null when a wildcard pattern isn't valid, as Word warns. */
export function findPattern(query: string, options: FindOptions): RegExp | null {
  if (!query) return null;
  let source: string;
  try {
    if (options.wildcards) source = wildcardSource(query);
    else {
      const skipped = [
        ...(options.ignoreSpace ? ['[ \\t\\u00a0]'] : []),
        ...(options.ignorePunct ? ['\\p{P}'] : []),
      ];
      const tokens = plainTokens(query).filter(
        (token) => !(options.ignoreSpace && token.space) && !(options.ignorePunct && token.punct),
      );
      if (!tokens.length) return null;
      const between = skipped.length ? `(?:${skipped.join('|')})*` : '';
      source = tokens.map((token) => token.source).join(between);
      const start = options.wholeWords || options.prefix;
      const end = options.wholeWords || options.suffix;
      source = `${start ? `(?<!${WORD_CHAR})` : ''}(?:${source})${end ? `(?!${WORD_CHAR})` : ''}`;
    }
    return new RegExp(source, `gu${options.matchCase || options.wildcards ? '' : 'i'}`);
  } catch {
    return null;
  }
}

/** Every run of the document Find finds, in order. */
export function findAll(doc: PMNode, query: string, options: FindOptions): Match[] {
  const pattern = findPattern(query, options);
  if (!pattern) return [];
  const { text, starts, ends } = docText(doc);
  const found: Match[] = [];
  for (const hit of text.matchAll(pattern)) {
    const end = hit.index + hit[0].length;
    if (end === hit.index) continue;
    const from = starts[hit.index];
    const to = ends[end - 1];
    if (from === undefined || to === undefined) continue;
    found.push({
      from,
      to,
      text: hit[0],
      groups: hit.slice(1).map((group: string | undefined) => group ?? ''),
    });
  }
  return found;
}

/** The match Find Next goes to from a position: the first after it, round to the start again. */
export function nextMatch(matches: readonly Match[], pos: number, backwards = false): number {
  if (!matches.length) return -1;
  if (backwards) {
    for (let i = matches.length - 1; i >= 0; i--) if ((matches[i]?.to ?? 0) <= pos) return i;
    return matches.length - 1;
  }
  const index = matches.findIndex((match) => match.from >= pos);
  return index < 0 ? 0 : index;
}

/** Word's ^ codes, for replacement text, as the character each puts in. */
const REPLACE_CODES: Record<string, string> = {
  p: '\r',
  t: '\t',
  l: '\v',
  s: ' ',
  '~': '‑',
  '+': '—',
  '=': '–',
  '-': '­',
  '^': '^',
};

/** What Replace puts in for a match: ^& is what was found, and \1 a wildcard group. */
export function replacementText(template: string, match: Match, options: FindOptions): string {
  const text = literalReplacement(template, match, options);
  return options.matchCase || options.wildcards || template.includes('^&')
    ? text
    : inCaseOf(match.text, text);
}

/** As Word does when the case doesn't matter: REPORT becomes STUDY and Report becomes Study. */
function inCaseOf(found: string, text: string): string {
  const letters = found.replace(/\P{L}/gu, '');
  const first = letters.slice(0, 1);
  if (!first || first === first.toLowerCase()) return text;
  if (letters.length > 1 && letters === letters.toUpperCase()) return text.toUpperCase();
  return text.slice(0, 1).toUpperCase() + text.slice(1);
}

function literalReplacement(template: string, match: Match, options: FindOptions): string {
  let out = '';
  for (let i = 0; i < template.length; i++) {
    const char = template.charAt(i);
    const next = template.charAt(i + 1);
    if (char === '^' && next === '&') {
      out += match.text;
      i++;
    } else if (char === '^' && REPLACE_CODES[next] !== undefined) {
      out += REPLACE_CODES[next];
      i++;
    } else if (char === '\\' && options.wildcards && /\d/.test(next)) {
      out += match.groups[Number(next) - 1] ?? '';
      i++;
    } else out += char;
  }
  return out;
}
