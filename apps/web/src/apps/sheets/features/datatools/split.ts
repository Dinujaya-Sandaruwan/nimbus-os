/**
 * How the Convert Text to Columns Wizard cuts a line into fields: at
 * delimiters (step 2 for Delimited) or at break lines (step 2 for Fixed
 * width).
 */

/** The text qualifier, which keeps delimiters inside it from splitting. */
export type TextQualifier = '"' | "'" | null;

/** Step 2's settings for Delimited data. */
export interface Delimiters {
  tab: boolean;
  semicolon: boolean;
  comma: boolean;
  space: boolean;
  /** "Other": one character; empty for none. */
  other: string;
  /** "Treat consecutive delimiters as one". */
  consecutive: boolean;
  qualifier: TextQualifier;
}

/** What the wizard starts with: Tab ticked and `"` as qualifier, as in Excel. */
export const DEFAULT_DELIMITERS: Readonly<Delimiters> = Object.freeze({
  tab: true,
  semicolon: false,
  comma: false,
  space: false,
  other: '',
  consecutive: false,
  qualifier: '"',
});

function delimiterSet(options: Delimiters): Set<string> {
  const set = new Set<string>();
  if (options.tab) set.add('\t');
  if (options.semicolon) set.add(';');
  if (options.comma) set.add(',');
  if (options.space) set.add(' ');
  if (options.other) set.add(options.other.charAt(0));
  return set;
}

/**
 * A line cut at the delimiters ticked. A field that starts with the
 * qualifier runs to the matching closing one, keeping delimiters inside
 * it, and a doubled qualifier inside stands for one; the qualifiers
 * themselves go. With "Treat consecutive delimiters as one", a run of
 * delimiters cuts once.
 */
export function splitDelimited(line: string, options: Delimiters): string[] {
  const delimiters = delimiterSet(options);
  const quote = options.qualifier;
  const fields: string[] = [];
  let field = '';
  let i = 0;
  let atStart = true;
  while (i < line.length) {
    const char = line.charAt(i);
    if (atStart && quote !== null && char === quote) {
      // A qualified stretch: to the closing qualifier, or the end of the line.
      i++;
      while (i < line.length) {
        if (line.charAt(i) === quote) {
          if (line.charAt(i + 1) === quote) {
            field += quote;
            i += 2;
            continue;
          }
          i++;
          break;
        }
        field += line.charAt(i++);
      }
      atStart = false;
      continue;
    }
    if (delimiters.has(char)) {
      fields.push(field);
      field = '';
      i++;
      if (options.consecutive) while (i < line.length && delimiters.has(line.charAt(i))) i++;
      atStart = true;
      continue;
    }
    field += char;
    atStart = false;
    i++;
  }
  fields.push(field);
  return fields;
}

/**
 * A line cut at break positions (character counts from its start), each
 * field without the spaces padding it out to the next break.
 */
export function splitFixed(line: string, breaks: readonly number[]): string[] {
  const cuts = [...new Set(breaks)].filter((at) => at > 0).sort((a, b) => a - b);
  const fields: string[] = [];
  let from = 0;
  for (const at of [...cuts, Infinity]) {
    fields.push(line.slice(from, at === Infinity ? undefined : at).trim());
    from = at;
  }
  return fields;
}

const isBlank = (char: string) => char === '' || char === ' ';

/**
 * The break lines the wizard proposes for Fixed width: after each run of
 * spaces (or line ends) that every line shares, where some line's next
 * field starts.
 */
export function guessBreaks(lines: readonly string[]): number[] {
  const width = Math.max(0, ...lines.map((line) => line.length));
  const breaks: number[] = [];
  for (let at = 1; at < width; at++) {
    const gap = lines.every((line) => isBlank(line.charAt(at - 1)));
    const starts = lines.some((line) => !isBlank(line.charAt(at)));
    const after = lines.some((line) => line.slice(0, at).trim() !== '');
    if (gap && starts && after) breaks.push(at);
  }
  return breaks;
}
