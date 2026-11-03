/**
 * Writes one property's value back into a note's frontmatter. Only that property's
 * lines change, and in the form it was written, as the rest may be anything.
 */
import { closingLineOf, readProperties, type PropertyValue } from './frontmatter';

/** What YAML would read as something other than the text, written plainly. */
const NEEDS_QUOTES = /^[\s!"#%&'*,>?@[\]`{|}]|^-\s|^:|:\s|\s#|:$|\s$/;
const NEEDS_QUOTES_IN_LIST = /[,[\]{}]/;

const quoted = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

const oneLine = (text: string) => text.replace(/\s*[\r\n]+\s*/g, ' ');

function scalar(text: string): string {
  const line = oneLine(text);
  return NEEDS_QUOTES.test(line) ? quoted(line) : line;
}

function listItem(text: string): string {
  const line = oneLine(text);
  return NEEDS_QUOTES.test(line) || NEEDS_QUOTES_IN_LIST.test(line) ? quoted(line) : line;
}

function writeValue(lines: readonly string[], value: PropertyValue): string[] {
  const first = lines[0] ?? '';
  const colon = first.indexOf(':');
  const key = first.slice(0, colon + 1);
  const was = first.slice(colon + 1).trim();
  const isQuoted = /^["']/.test(was);
  const comment = isQuoted ? '' : (/\s+#\s.*$/.exec(first.trimEnd())?.[0] ?? '');
  const shape = comment ? was.slice(0, was.length - comment.trim().length).trim() : was;

  if (value === null) return [`${key}${comment}`];
  if (typeof value === 'string') {
    const text = isQuoted ? quoted(oneLine(value)) : scalar(value);
    return [`${key} ${text}${comment}`];
  }
  if (!value.length) return [`${key} []${comment}`];
  if (shape.startsWith('[') && !shape.startsWith('[[')) {
    return [`${key} [${value.map(listItem).join(', ')}]${comment}`];
  }
  const indent = /^(\s*)-/.exec(lines[1] ?? '')?.[1] ?? '  ';
  return [`${key}${comment}`, ...value.map((item) => `${indent}- ${scalar(item)}`)];
}

/** The note with its property at `index` set to `value`, or as it was if that can't be done. */
export function setProperty(source: string, index: number, value: PropertyValue): string {
  const lines = source.split('\n');
  const endLine = closingLineOf(lines);
  if (endLine === -1) return source;
  const span = readProperties(lines, endLine)[index];
  if (!span || span.property.complex) return source;
  const own = lines.slice(span.from, span.to);
  const lineEnd = own[0]?.endsWith('\r') ? '\r' : '';
  const written = writeValue(
    own.map((line) => line.replace(/\r$/, '')),
    value,
  ).map((line) => line + lineEnd);
  lines.splice(span.from, own.length, ...written);
  return lines.join('\n');
}
