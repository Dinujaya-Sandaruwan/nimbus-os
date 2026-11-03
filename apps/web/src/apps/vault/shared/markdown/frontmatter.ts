/**
 * The YAML block at the top of a note, read as Obsidian's Properties panel
 * shows it: simple values and lists. Anything fancier is kept as text rather
 * than being dropped, and it's never rewritten here.
 */

export type PropertyValue = string | string[] | null;

export interface Frontmatter {
  properties: { key: string; value: PropertyValue }[];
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

/** Reads the frontmatter at the head of `lines`, or null when the note has none. */
export function parseFrontmatter(lines: readonly string[]): Frontmatter | null {
  if ((lines[0] ?? '').trimEnd() !== '---') return null;
  let endLine = -1;
  for (let i = 1; i < lines.length; i++) {
    const line = (lines[i] ?? '').trimEnd();
    if (line === '---' || line === '...') {
      endLine = i;
      break;
    }
  }
  if (endLine === -1) return null;

  const properties: Frontmatter['properties'] = [];
  for (let i = 1; i < endLine; i++) {
    const line = lines[i] ?? '';
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const match = /^([^\s:#][^:]*?)\s*:(?:\s+(.*))?\s*$/.exec(line);
    if (!match || /^\s/.test(line)) continue;
    const key = unquote(match[1] ?? '');
    const value = stripComment(match[2] ?? '').trim();

    if (/^\[.*\]$/.test(value) && !value.startsWith('[[')) {
      properties.push({ key, value: splitFlow(value.slice(1, -1)) });
      continue;
    }
    if (value && !/^[|>][+-]?$/.test(value)) {
      properties.push({ key, value: unquote(value) });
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
    if (!filled.length) {
      properties.push({ key, value: null });
    } else if (filled.every((text) => /^\s*-(\s|$)/.test(text))) {
      properties.push({
        key,
        value: filled.map((text) => unquote(text.replace(/^\s*-\s*/, ''))).filter(Boolean),
      });
    } else {
      const glue = value.startsWith('>') ? ' ' : '\n';
      properties.push({ key, value: filled.map((text) => text.trim()).join(glue) });
    }
  }
  return { properties, endLine };
}

/** A property's values as a list, whichever way it was written. */
export function propertyList(value: PropertyValue): string[] {
  if (value === null) return [];
  return typeof value === 'string' ? [value] : value;
}
