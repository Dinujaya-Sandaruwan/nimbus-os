/**
 * The YAML block at the top of a note, read as Obsidian's Properties panel
 * shows it: simple values and lists. Anything fancier is kept as text rather
 * than being dropped, and it's marked so that it isn't rewritten.
 */

export type PropertyValue = string | string[] | null;

export interface Frontmatter {
  properties: {
    key: string;
    value: PropertyValue;
    /** More than a value or a list, like a map or a block of text: shown, never rewritten. */
    complex?: true;
  }[];
  /** The line holding the closing "---". */
  endLine: number;
}

function unquote(value: string): string {
  const text = value.trim();
  if (text.length >= 2) {
    const quote = text[0];
    if ((quote === '"' || quote === "'") && text.endsWith(quote)) {
      const inner = text.slice(1, -1);
      return quote === '"' ? inner.replace(/\\(["\\])/g, '$1') : inner.replace(/''/g, "'");
    }
  }
  return text;
}

/** Splits "a, 'b, c', d" on the commas outside quotes and [[links]]. */
function splitFlow(body: string): string[] {
  const parts: string[] = [];
  let part = '';
  let quote: string | null = null;
  let depth = 0;
  for (const char of body) {
    if (quote) {
      if (char === quote) quote = null;
      part += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      part += char;
    } else if (char === '[') {
      depth++;
      part += char;
    } else if (char === ']') {
      depth--;
      part += char;
    } else if (char === ',' && depth === 0) {
      parts.push(part);
      part = '';
    } else {
      part += char;
    }
  }
  parts.push(part);
  return parts.map(unquote).filter(Boolean);
}

function stripComment(value: string): string {
  // YAML comments need a space first; a "#tag" as a whole value isn't one.
  if (/^["']/.test(value.trim())) return value;
  return value.replace(/\s+#\s.*$/, '');
}

export function closingLineOf(lines: readonly string[]): number {
  if ((lines[0] ?? '').trimEnd() !== '---') return -1;
  for (let i = 1; i < lines.length; i++) {
    const line = (lines[i] ?? '').trimEnd();
    if (line === '---' || line === '...') return i;
  }
  return -1;
}

/** A property, and which of the note's lines it takes up: `from` up to before `to`. */
export interface PropertySpan {
  property: Frontmatter['properties'][number];
  from: number;
  to: number;
}

/** Reads the properties between the opening line and the one at `endLine`. */
export function readProperties(lines: readonly string[], endLine: number): PropertySpan[] {
  const spans: PropertySpan[] = [];
  for (let i = 1; i < endLine; i++) {
    const from = i;
    const line = lines[i] ?? '';
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const match = /^([^\s:#][^:]*?)\s*:(?:\s+(.*))?\s*$/.exec(line);
    if (!match || /^\s/.test(line)) continue;
    const key = unquote(match[1] ?? '');
    const value = stripComment(match[2] ?? '').trim();

    if (/^\[.*\]$/.test(value) && !value.startsWith('[[')) {
      spans.push({ property: { key, value: splitFlow(value.slice(1, -1)) }, from, to: i + 1 });
      continue;
    }
    if (value && !/^[|>][+-]?$/.test(value)) {
      spans.push({ property: { key, value: unquote(value) }, from, to: i + 1 });
      continue;
    }

    // Whatever is indented, or starts with "- ", below the key belongs to it.
    const below: string[] = [];
    while (i + 1 < endLine) {
      const next = lines[i + 1] ?? '';
      if (next.trim() && !/^\s/.test(next) && !/^-(\s|$)/.test(next)) break;
      below.push(next);
      i++;
    }
    const filled = below.filter((text) => text.trim());
    // Blank lines run to the next key, but they aren't the property's own.
    let to = i + 1;
    while (to - 1 > from && !(lines[to - 1] ?? '').trim()) to--;
    let property: Frontmatter['properties'][number];
    if (!filled.length) {
      property = { key, value: null };
    } else if (filled.every((text) => /^\s*-(\s|$)/.test(text))) {
      property = {
        key,
        value: filled.map((text) => unquote(text.replace(/^\s*-\s*/, ''))).filter(Boolean),
      };
    } else {
      const glue = value.startsWith('>') ? ' ' : '\n';
      property = { key, value: filled.map((text) => text.trim()).join(glue), complex: true };
    }
    spans.push({ property, from, to });
  }
  return spans;
}

/** Reads the frontmatter at the head of `lines`, or null when the note has none. */
export function parseFrontmatter(lines: readonly string[]): Frontmatter | null {
  const endLine = closingLineOf(lines);
  if (endLine === -1) return null;
  return { properties: readProperties(lines, endLine).map(({ property }) => property), endLine };
}

/** A property's values as a list, whichever way it was written. */
export function propertyList(value: PropertyValue): string[] {
  if (value === null) return [];
  return typeof value === 'string' ? [value] : value;
}
