/** The delimiters a file may use, in the order a tie goes to. */
export const DELIMITERS = [',', '\t', ';', '|'] as const;

/** How many lines delimiter detection looks at. */
const SAMPLE_LINES = 20;

/** The text without a byte order mark. */
export const stripBom = (text: string): string =>
  text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

/**
 * Rows of fields, as RFC 4180 reads them: fields quoted with `"` may hold
 * the delimiter, line breaks and `""` for a quote; lines end with CRLF, LF
 * or CR. A final line break doesn't start another row. Text after a closing
 * quote is kept, as Excel keeps it.
 */
export function parseRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let i = 0;
  const endField = () => {
    row.push(field);
    field = '';
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };
  while (i < text.length) {
    const char = text[i] ?? '';
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
      } else field += char;
      i += 1;
      continue;
    }
    if (char === '"' && field === '') quoted = true;
    else if (char === delimiter) endField();
    else if (char === '\r' || char === '\n') {
      endRow();
      if (char === '\r' && text[i + 1] === '\n') i += 1;
    } else field += char;
    i += 1;
  }
  if (field !== '' || row.length > 0 || quoted) endRow();
  return rows;
}

/** How many times `delimiter` separates fields on each of the first lines, quotes respected. */
function countsPerLine(text: string, delimiter: string): number[] {
  const counts: number[] = [];
  let count = 0;
  let quoted = false;
  for (let i = 0; i < text.length && counts.length < SAMPLE_LINES; i++) {
    const char = text[i];
    if (char === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (char === delimiter) count += 1;
    else if (char === '\n' || (char === '\r' && text[i + 1] !== '\n')) {
      counts.push(count);
      count = 0;
    }
  }
  if (count > 0) counts.push(count);
  return counts;
}

/**
 * The delimiter a file most likely uses: of those that appear, the one
 * splitting the most lines into the same number of fields, then the one
 * splitting them most. A comma when none appears.
 */
export function detectDelimiter(text: string): string {
  let best: { delimiter: string; steady: number; fields: number } | undefined;
  for (const delimiter of DELIMITERS) {
    const counts = countsPerLine(text, delimiter);
    const first = counts[0] ?? 0;
    if (!counts.some((count) => count > 0)) continue;
    const steady = counts.filter((count) => count === first && count > 0).length;
    if (!best || steady > best.steady || (steady === best.steady && first > best.fields))
      best = { delimiter, steady, fields: first };
  }
  return best?.delimiter ?? ',';
}

/** A field as a delimited file writes it: quoted when it holds the delimiter, a quote or a line break. */
export function quoteField(field: string, delimiter: string): string {
  return field.includes(delimiter) || /["\r\n]/.test(field)
    ? `"${field.replaceAll('"', '""')}"`
    : field;
}
