import type { DateSystem } from '../../shared/format/dates';
import { formatValue } from '../../shared/format/numberFormat';
import { DEFAULT_COL_WIDTH } from '../../shared/model/sheet';
import { DEFAULT_STYLE, type BorderEdge, type CellStyle } from '../../shared/model/styles';
import { borderLine, fillColor, textDecoration } from '../../shared/render/cellCss';
import { cssColor } from '../../shared/render/colors';

import { clipAt, clipHasContent, clipStyleAt, putClip, type Snapshot } from './snapshot';

/**
 * The clipboard's text forms, so other apps can take what Sheets copies
 * and Sheets can take what they copy: tab-separated text, each cell as it
 * shows, and an HTML table carrying the formatting, as Excel puts both on
 * the clipboard.
 */

/** The rows and columns of a snapshot that hold something, so a whole column copies as its data. */
function extent(snapshot: Snapshot): { rows: number; cols: number } {
  if (!snapshot.wholeCols && !snapshot.wholeRows) return snapshot;
  let rows = 0;
  let cols = 0;
  for (const [r, line] of snapshot.cells)
    for (const [c, cell] of line)
      if (clipHasContent(cell)) {
        rows = Math.max(rows, r + 1);
        cols = Math.max(cols, c + 1);
      }
  return {
    rows: snapshot.wholeCols ? rows : snapshot.rows,
    cols: snapshot.wholeRows ? cols : snapshot.cols,
  };
}

/** A cell's text as it shows in its number format. */
function shownText(snapshot: Snapshot, r: number, c: number, dateSystem: DateSystem): string {
  const cell = clipAt(snapshot, r, c);
  if (!cell) return '';
  if (cell.text !== undefined) return cell.text;
  const style = snapshot.styles[clipStyleAt(snapshot, r, c)] ?? DEFAULT_STYLE;
  return formatValue(cell.value, style.numFmt, { dateSystem }).text;
}

/** Quotes a field holding a tab, line break or quote, as Excel does. */
function quoteField(text: string): string {
  return /[\t\n\r"]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A snapshot as tab-separated text, each row ending in CRLF, as Excel copies it. */
export function snapshotText(snapshot: Snapshot, dateSystem: DateSystem = 1900): string {
  const { rows, cols } = extent(snapshot);
  const lines: string[] = [];
  for (let r = 0; r < rows; r++) {
    const fields: string[] = [];
    for (let c = 0; c < cols; c++) fields.push(quoteField(shownText(snapshot, r, c, dateSystem)));
    lines.push(`${fields.join('\t')}\r\n`);
  }
  return lines.join('');
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function borderCss(edge: BorderEdge | null): string | undefined {
  if (!edge) return undefined;
  const line = borderLine(edge, 1);
  return `${String(line.width)}px ${line.style} ${line.color}`;
}

/** A style as inline CSS for a table cell. */
function styleCss(style: Readonly<CellStyle>): string {
  const rules: [string, string | undefined][] = [
    ['font-family', style.fontName === DEFAULT_STYLE.fontName ? undefined : style.fontName],
    [
      'font-size',
      style.fontSize === DEFAULT_STYLE.fontSize ? undefined : `${String(style.fontSize)}pt`,
    ],
    ['font-weight', style.bold ? '700' : undefined],
    ['font-style', style.italic ? 'italic' : undefined],
    ['text-decoration', textDecoration(style)],
    ['color', cssColor(style.fontColor)],
    ['background', fillColor(style.fill)],
    [
      'text-align',
      style.hAlign === 'left' || style.hAlign === 'center' || style.hAlign === 'right'
        ? style.hAlign
        : undefined,
    ],
    [
      'vertical-align',
      style.vAlign === 'bottom' ? undefined : style.vAlign === 'center' ? 'middle' : 'top',
    ],
    ['white-space', style.wrap ? 'normal' : undefined],
    ['border-top', borderCss(style.borderTop)],
    ['border-bottom', borderCss(style.borderBottom)],
    ['border-left', borderCss(style.borderLeft)],
    ['border-right', borderCss(style.borderRight)],
    [
      'mso-number-format',
      style.numFmt === 'General' ? undefined : `"${style.numFmt.replace(/"/g, '\\"')}"`,
    ],
  ];
  return rules
    .filter((rule): rule is [string, string] => rule[1] !== undefined)
    .map(([name, value]) => `${name}:${value}`)
    .join(';');
}

/** The attribute marking a table as copied from Sheets, with the copy's id. */
export const CLIP_ATTRIBUTE = 'data-sheets-clip';

/**
 * A snapshot as an HTML table, with each cell's formatting inline,
 * merged cells spanning, and column widths, as Excel copies for other
 * apps. `id` marks the table, so Sheets knows its own copy again.
 */
export function snapshotHtml(
  snapshot: Snapshot,
  id: string,
  dateSystem: DateSystem = 1900,
): string {
  const { rows, cols } = extent(snapshot);
  const covered = new Set<string>();
  const spans = new Map<string, { rows: number; cols: number }>();
  for (const merge of snapshot.merges) {
    spans.set(`${String(merge.top)},${String(merge.left)}`, {
      rows: merge.bottom - merge.top + 1,
      cols: merge.right - merge.left + 1,
    });
    for (let r = merge.top; r <= merge.bottom; r++)
      for (let c = merge.left; c <= merge.right; c++)
        if (r !== merge.top || c !== merge.left) covered.add(`${String(r)},${String(c)}`);
  }
  const out: string[] = [
    `<table ${CLIP_ATTRIBUTE}="${escapeHtml(id)}" border="0" cellpadding="0" cellspacing="0" style="border-collapse:collapse">`,
  ];
  for (let c = 0; c < cols; c++)
    out.push(`<col width="${String(Math.round(snapshot.colWidths.get(c) ?? DEFAULT_COL_WIDTH))}">`);
  for (let r = 0; r < rows; r++) {
    const height = snapshot.rowHeights.get(r);
    out.push(height === undefined ? '<tr>' : `<tr height="${String(Math.round(height))}">`);
    for (let c = 0; c < cols; c++) {
      const key = `${String(r)},${String(c)}`;
      if (covered.has(key)) continue;
      const span = spans.get(key);
      const css = styleCss(snapshot.styles[clipStyleAt(snapshot, r, c)] ?? DEFAULT_STYLE);
      const attributes = [
        span && span.rows > 1 ? ` rowspan="${String(span.rows)}"` : '',
        span && span.cols > 1 ? ` colspan="${String(span.cols)}"` : '',
        css ? ` style="${escapeHtml(css)}"` : '',
      ].join('');
      const text = escapeHtml(shownText(snapshot, r, c, dateSystem)).replace(/\r?\n/g, '<br>');
      out.push(`<td${attributes}>${text}</td>`);
    }
    out.push('</tr>');
  }
  out.push('</table>');
  return `<html><body>${out.join('')}</body></html>`;
}

/**
 * Tab-separated text as rows of fields, reading quoted fields as Excel
 * does (a quoted field may hold tabs and line breaks). A last line break
 * ends the last row rather than starting an empty one.
 */
export function parseTabText(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let i = 0;
  let quoted = false;
  let started = true;
  while (i < text.length) {
    const ch = text[i] as string;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 2;
        continue;
      }
      if (ch === '"') {
        quoted = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"' && started && field === '') {
      quoted = true;
      started = false;
      i++;
      continue;
    }
    started = false;
    if (ch === '\t') {
      row.push(field);
      field = '';
      started = true;
      i++;
    } else if (ch === '\r' || ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      started = true;
      i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
    } else {
      field += ch;
      i++;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** An empty snapshot of the given size, for building one from another app's data. */
function emptySnapshot(rows: number, cols: number): Snapshot {
  return {
    rows,
    cols,
    top: 0,
    left: 0,
    cells: new Map(),
    styles: [DEFAULT_STYLE],
    rowStyles: new Map(),
    colStyles: new Map(),
    merges: [],
    colWidths: new Map(),
    rowHeights: new Map(),
    wholeCols: false,
    wholeRows: false,
    extras: {},
  };
}

/** Text from another app as a snapshot of cells to enter as if typed; null when empty. */
export function textSnapshot(text: string): Snapshot | null {
  const rows = parseTabText(text);
  const cols = rows.reduce((most, row) => Math.max(most, row.length), 0);
  if (!rows.length || !cols) return null;
  const snapshot = emptySnapshot(rows.length, cols);
  rows.forEach((fields, r) =>
    fields.forEach((field, c) => {
      if (field !== '')
        putClip(snapshot, r, c, { row: r, col: c, value: null, text: field, style: 0 });
    }),
  );
  return snapshot;
}

/** A CSS colour as the hex a workbook keeps, or null for one it can't read. */
function hexColor(css: string | undefined): string | null {
  if (!css) return null;
  const value = css.trim().toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(value);
  if (short)
    return `#${short
      .slice(1)
      .map((d) => `${d ?? ''}${d ?? ''}`)
      .join('')}`.toUpperCase();
  if (/^#[0-9a-f]{6}$/.test(value)) return value.toUpperCase();
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(value);
  if (rgb && (rgb[4] === undefined || Number(rgb[4]) > 0))
    return `#${rgb
      .slice(1, 4)
      .map((n) => Number(n).toString(16).padStart(2, '0'))
      .join('')}`.toUpperCase();
  const named: Record<string, string> = {
    black: '#000000',
    white: '#FFFFFF',
    red: '#FF0000',
    green: '#008000',
    blue: '#0000FF',
    yellow: '#FFFF00',
    gray: '#808080',
    grey: '#808080',
    orange: '#FFA500',
    purple: '#800080',
  };
  return named[value] ?? null;
}

/** Reads `name:value;...` CSS into a map, later rules winning. */
function readCss(text: string, into: Map<string, string> = new Map()): Map<string, string> {
  for (const rule of text.split(';')) {
    const colon = rule.indexOf(':');
    if (colon < 0) continue;
    const name = rule.slice(0, colon).trim().toLowerCase();
    const value = rule.slice(colon + 1).trim();
    if (name && value) into.set(name, value);
  }
  return into;
}

/** The formatting a table cell's CSS gives, as a style patch. */
function cssStyle(css: Map<string, string>, tag: string): Partial<CellStyle> {
  const patch: Partial<CellStyle> = {};
  const weight = css.get('font-weight');
  if (tag === 'th' || tag === 'b' || tag === 'strong' || weight === 'bold' || Number(weight) >= 600)
    patch.bold = true;
  if (css.get('font-style') === 'italic') patch.italic = true;
  const decoration = css.get('text-decoration') ?? css.get('text-decoration-line') ?? '';
  if (decoration.includes('underline')) patch.underline = 'single';
  if (decoration.includes('line-through')) patch.strike = true;
  const color = hexColor(css.get('color'));
  if (color && color !== '#000000') patch.fontColor = color;
  const back = hexColor(css.get('background-color') ?? css.get('background'));
  if (back && back !== '#FFFFFF') patch.fill = { pattern: 'solid', color: back };
  const align = css.get('text-align');
  if (align === 'left' || align === 'center' || align === 'right') patch.hAlign = align;
  const size = /^([\d.]+)(pt|px)$/.exec(css.get('font-size') ?? '');
  if (size) {
    const points = size[2] === 'px' ? (Number(size[1]) * 3) / 4 : Number(size[1]);
    if (points >= 1 && points <= 409) patch.fontSize = Math.round(points * 2) / 2;
  }
  const family = css.get('font-family')?.split(',')[0]?.replace(/["']/g, '').trim();
  if (family) patch.fontName = family;
  if (css.get('white-space') === 'normal' || css.get('white-space') === 'pre-wrap')
    patch.wrap = true;
  return patch;
}

/** Class rules from a document's style sheets, as Excel's HTML puts its formatting there. */
function classRules(doc: Document): Map<string, string> {
  const rules = new Map<string, string>();
  for (const sheet of Array.from(doc.querySelectorAll('style'))) {
    const text = sheet.textContent.replace(/<!--|-->/g, '');
    for (const match of text.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const body = match[2] ?? '';
      for (const selector of (match[1] ?? '').split(','))
        for (const name of selector.trim().matchAll(/\.([\w-]+)$/g))
          if (name[1]) rules.set(name[1], `${rules.get(name[1]) ?? ''};${body}`);
    }
  }
  return rules;
}

/** A table cell's text, line breaks kept. */
function cellContent(cell: HTMLTableCellElement): string {
  const copy = cell.cloneNode(true) as HTMLElement;
  for (const br of Array.from(copy.querySelectorAll('br'))) br.replaceWith('\n');
  return (copy.textContent ?? '').replace(/ /g, ' ').replace(/^\s*\n|\n\s*$/g, '');
}

/**
 * The first table in HTML from another app (a spreadsheet or a web page)
 * as a snapshot of cells to enter as typed, with the formatting its CSS
 * gives and its spanning cells merged; null when it holds no table.
 */
export function htmlSnapshot(html: string): Snapshot | null {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const table = doc.querySelector('table');
  if (!table) return null;
  const classes = classRules(doc);
  const taken = new Set<string>();
  const found: { r: number; c: number; text: string; patch: Partial<CellStyle> }[] = [];
  const merges: { top: number; left: number; bottom: number; right: number }[] = [];
  let cols = 0;
  const rows = Array.from(table.rows);
  rows.forEach((tr, r) => {
    let c = 0;
    for (const td of Array.from(tr.cells)) {
      while (taken.has(`${String(r)},${String(c)}`)) c++;
      const rowSpan = Math.max(1, td.rowSpan || 1);
      const colSpan = Math.max(1, td.colSpan || 1);
      for (let i = 0; i < rowSpan; i++)
        for (let j = 0; j < colSpan; j++) taken.add(`${String(r + i)},${String(c + j)}`);
      if (rowSpan > 1 || colSpan > 1)
        merges.push({ top: r, left: c, bottom: r + rowSpan - 1, right: c + colSpan - 1 });
      const css = new Map<string, string>();
      for (const name of Array.from(td.classList)) readCss(classes.get(name) ?? '', css);
      readCss(td.getAttribute('style') ?? '', css);
      const inner =
        td.querySelector('b, strong') &&
        td.textContent === td.querySelector('b, strong')?.textContent;
      const patch = cssStyle(css, inner ? 'b' : td.tagName.toLowerCase());
      found.push({ r, c, text: cellContent(td), patch });
      c += colSpan;
      cols = Math.max(cols, c);
    }
  });
  if (!rows.length || !cols) return null;
  const snapshot = emptySnapshot(rows.length, cols);
  snapshot.merges = merges;
  const ids = new Map<string, number>();
  for (const { r, c, text, patch } of found) {
    let style = 0;
    if (Object.keys(patch).length) {
      const key = JSON.stringify(patch);
      style = ids.get(key) ?? snapshot.styles.length;
      if (!ids.has(key)) {
        ids.set(key, style);
        snapshot.styles.push({ ...DEFAULT_STYLE, ...patch });
      }
    }
    if (text !== '' || style) putClip(snapshot, r, c, { row: r, col: c, value: null, text, style });
  }
  Array.from(table.querySelectorAll('col')).forEach((col, c) => {
    const width = Number(col.getAttribute('width'));
    if (width > 0 && width !== DEFAULT_COL_WIDTH) snapshot.colWidths.set(c, width);
  });
  return snapshot;
}

/** The id in HTML Sheets copied, or null for anyone else's. */
export function clipIdOf(html: string): string | null {
  const match = new RegExp(`${CLIP_ATTRIBUTE}="([^"]*)"`).exec(html);
  return match?.[1] ?? null;
}
