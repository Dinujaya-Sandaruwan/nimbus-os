/**
 * Block Markdown: headings, lists, tasks, quotes, callouts, tables, code,
 * frontmatter and footnotes. Every block remembers its line in the source, so
 * a checkbox can be ticked in the file and a search hit can be scrolled to.
 */
import { parseFrontmatter, type Frontmatter } from './frontmatter';
import { htmlBlockEnd, htmlInterrupts } from './html';
import { parseInline, plainText, type Inline } from './inline';

export interface ListItem {
  blocks: Block[];
  /** null for plain items; otherwise whether the box is ticked. */
  checked: boolean | null;
  /** The character in the box, for themes of task like [/] or [-]. */
  mark: string | null;
  line: number;
}

export type Align = 'left' | 'center' | 'right' | null;

export type Block =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: Inline[]; line: number }
  | { type: 'paragraph'; children: Inline[]; line: number }
  | { type: 'list'; ordered: boolean; start: number; items: ListItem[]; line: number }
  | { type: 'quote'; blocks: Block[]; line: number }
  | {
      type: 'callout';
      kind: string;
      title: Inline[] | null;
      fold: '+' | '-' | null;
      blocks: Block[];
      line: number;
    }
  | { type: 'code'; language: string; text: string; line: number }
  | { type: 'math'; text: string; line: number }
  | { type: 'table'; align: Align[]; head: Inline[][]; rows: Inline[][][]; line: number }
  | { type: 'rule'; line: number }
  /** Raw HTML, kept as written until the reader makes it safe to draw. */
  | { type: 'html'; raw: string; line: number };

export interface Footnote {
  id: string;
  blocks: Block[];
  line: number;
}

export interface ParsedNote {
  frontmatter: Frontmatter | null;
  blocks: Block[];
  footnotes: Footnote[];
}

/** A line of source and where it was in the file, indents already stripped. */
interface Line {
  text: string;
  at: number;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*(.*)$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))??(?:[ \t]+#+)?[ \t]*$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/;
const QUOTE = /^ {0,3}>/;
const LIST_ITEM = /^([ \t]*)([-*+]|\d{1,9}[.)])(?:([ \t]+)(.*))?$/;
const TASK = /^\[(.)\](?:[ \t]+(.*)|$)/;
const TABLE_DELIMITER = /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-*:?[ \t]*)*\|?[ \t]*$/;
const FOOTNOTE_DEF = /^ {0,3}\[\^([^\]\s]+)\]:[ \t]*(.*)$/;
const CALLOUT = /^\[!([^\]\s]+)\]([+-])?[ \t]*(.*)$/;
const BLOCK_ID = /[ \t]\^[A-Za-z0-9-]+[ \t]*$/;

function indentOf(text: string): number {
  let width = 0;
  for (const char of text) {
    if (char === ' ') width++;
    else if (char === '\t') width += 4 - (width % 4);
    else break;
  }
  return width;
}

/** Removes up to `width` columns of indent, counting a tab as up to four. */
function dedent(text: string, width: number): string {
  let column = 0;
  let at = 0;
  while (at < text.length && column < width) {
    const char = text[at];
    if (char === ' ') column++;
    else if (char === '\t') column += 4 - (column % 4);
    else break;
    at++;
  }
  return ' '.repeat(Math.max(0, column - width)) + text.slice(at);
}

const isBlank = (text: string) => !text.trim();

/** The cells of a table row; a bar inside code, or a [[link|alias]], isn't a border. */
export function splitRow(row: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let code = false;
  let link = false;
  const trimmed = row.trim();
  for (let i = 0; i < trimmed.length; i++) {
    const char = trimmed[i] ?? '';
    if (char === '\\' && trimmed[i + 1] === '|') {
      // Kept escaped inside a link, which reads it as the alias bar.
      cell += link ? '\\|' : '|';
      i++;
    } else if (char === '`') {
      code = !code;
      cell += char;
    } else if (!code && trimmed.startsWith('[[', i)) {
      link = true;
      cell += char;
    } else if (!code && trimmed.startsWith(']]', i)) {
      link = false;
      cell += char;
    } else if (char === '|' && !code && !link) {
      cells.push(cell);
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell);
  if (trimmed.startsWith('|')) cells.shift();
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) cells.pop();
  return cells.map((value) => value.trim());
}

function alignOf(cell: string): Align {
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  if (left && right) return 'center';
  if (left) return 'left';
  return right ? 'right' : null;
}

/** Whether a line ends the paragraph above it without needing a blank line first. */
function interrupts(line: string): boolean {
  if (FENCE.test(line) || HEADING.test(line) || QUOTE.test(line) || RULE.test(line)) return true;
  if (FOOTNOTE_DEF.test(line) || /^\s*\$\$/.test(line) || htmlInterrupts(line)) return true;
  const item = LIST_ITEM.exec(line);
  // "1986. A great year" in the middle of a paragraph isn't a list.
  return !!item?.[4]?.trim() && (!/\d/.test(item[2] ?? '') || /^1[.)]$/.test(item[2] ?? ''));
}

const inlineOf = (lines: Line[]) =>
  parseInline(lines.map((line) => line.text.trim().replace(BLOCK_ID, '')).join('\n'));

/** Parses a run of lines into blocks; quotes and list items come back through here. */
function parseBlocks(lines: Line[], footnotes: Footnote[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  const lineAt = (index: number) => lines[index]?.text ?? '';

  while (i < lines.length) {
    const line = lineAt(i);
    const at = lines[i]?.at ?? 0;
    if (isBlank(line)) {
      i++;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence && !(fence[1]?.startsWith('`') && fence[2]?.includes('`'))) {
      const marker = fence[1] ?? '```';
      const close = new RegExp(
        `^ {0,3}${marker.startsWith('`') ? '`' : '~'}{${marker.length},}\\s*$`,
      );
      const code: string[] = [];
      i++;
      while (i < lines.length && !close.test(lineAt(i))) code.push(lineAt(i++));
      i++;
      blocks.push({
        type: 'code',
        language: (fence[2] ?? '').trim().split(/\s/)[0] ?? '',
        text: code.join('\n'),
        line: at,
      });
      continue;
    }

    if (/^\s*\$\$/.test(line)) {
      const trimmed = line.trim();
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        blocks.push({ type: 'math', text: trimmed.slice(2, -2).trim(), line: at });
        i++;
        continue;
      }
      // With no closing line it's only text, or a stray $$ would swallow the rest of the note.
      let end = i + 1;
      while (end < lines.length && !lineAt(end).trim().endsWith('$$')) end++;
      if (end < lines.length) {
        const body = [trimmed.slice(2)];
        for (let inner = i + 1; inner < end; inner++) body.push(lineAt(inner));
        body.push(lineAt(end).trim().replace(/\$\$$/, ''));
        i = end + 1;
        blocks.push({ type: 'math', text: body.join('\n').trim(), line: at });
        continue;
      }
    }

    if (line.startsWith('%%')) {
      const rest = line.slice(2);
      if (!rest.includes('%%')) {
        i++;
        while (i < lines.length && !lineAt(i).includes('%%')) i++;
        i++;
        continue;
      }
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({
        type: 'heading',
        level: (heading[1]?.length ?? 1) as 1 | 2 | 3 | 4 | 5 | 6,
        children: parseInline(heading[2] ?? ''),
        line: at,
      });
      i++;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ type: 'rule', line: at });
      i++;
      continue;
    }

    if (QUOTE.test(line)) {
      const inner: Line[] = [];
      while (i < lines.length) {
        const current = lineAt(i);
        if (QUOTE.test(current)) {
          inner.push({
            text: current.replace(/^ {0,3}> ?/, ''),
            at: lines[i]?.at ?? 0,
          });
        } else if (
          !isBlank(current) &&
          !interrupts(current) &&
          !isBlank(inner[inner.length - 1]?.text ?? '')
        ) {
          // A lazy line: it carries on the paragraph without its own ">".
          inner.push({ text: current, at: lines[i]?.at ?? 0 });
        } else {
          break;
        }
        i++;
      }
      const callout = CALLOUT.exec(inner[0]?.text ?? '');
      if (callout) {
        blocks.push({
          type: 'callout',
          kind: (callout[1] ?? 'note').toLowerCase(),
          title: callout[3]?.trim() ? parseInline(callout[3].trim()) : null,
          fold: (callout[2] as '+' | '-' | undefined) ?? null,
          blocks: parseBlocks(inner.slice(1), footnotes),
          line: at,
        });
      } else {
        blocks.push({ type: 'quote', blocks: parseBlocks(inner, footnotes), line: at });
      }
      continue;
    }

    if (indentOf(line) >= 4) {
      const code: string[] = [];
      while (i < lines.length && (indentOf(lineAt(i)) >= 4 || isBlank(lineAt(i)))) {
        code.push(dedent(lineAt(i), 4));
        i++;
      }
      while (code.length && isBlank(code[code.length - 1] ?? '')) code.pop();
      blocks.push({ type: 'code', language: '', text: code.join('\n'), line: at });
      continue;
    }

    const footnote = FOOTNOTE_DEF.exec(line);
    if (footnote) {
      const inner: Line[] = [{ text: footnote[2] ?? '', at }];
      i++;
      while (i < lines.length) {
        const current = lineAt(i);
        if (isBlank(current)) {
          // A blank line only continues it if indented text follows.
          if (indentOf(lineAt(i + 1)) < 4) break;
          inner.push({ text: '', at: lines[i]?.at ?? 0 });
        } else if (indentOf(current) >= 4) {
          inner.push({ text: dedent(current, 4), at: lines[i]?.at ?? 0 });
        } else if (!interrupts(current) && !FOOTNOTE_DEF.test(current)) {
          inner.push({ text: current, at: lines[i]?.at ?? 0 });
        } else {
          break;
        }
        i++;
      }
      footnotes.push({ id: footnote[1] ?? '', blocks: parseBlocks(inner, footnotes), line: at });
      continue;
    }

    const htmlEnd = htmlBlockEnd(line);
    if (htmlEnd) {
      const raw: string[] = [];
      if (htmlEnd === 'blank') {
        while (i < lines.length && !isBlank(lineAt(i))) raw.push(lineAt(i++));
      } else {
        let closed = false;
        while (i < lines.length && !closed) {
          closed = htmlEnd.test(lineAt(i));
          raw.push(lineAt(i++));
        }
      }
      blocks.push({ type: 'html', raw: raw.join('\n'), line: at });
      continue;
    }

    if (LIST_ITEM.test(line)) {
      const list = parseList(lines, i, footnotes);
      blocks.push(list.block);
      i = list.next;
      continue;
    }

    if (line.includes('|') && TABLE_DELIMITER.test(lineAt(i + 1)) && lineAt(i + 1).includes('-')) {
      const head = splitRow(line);
      const delimiter = splitRow(lineAt(i + 1));
      if (head.length === delimiter.length) {
        const rows: Inline[][][] = [];
        i += 2;
        while (i < lines.length && !isBlank(lineAt(i)) && lineAt(i).includes('|')) {
          const cells = splitRow(lineAt(i));
          rows.push(head.map((_, column) => parseInline(cells[column] ?? '')));
          i++;
        }
        blocks.push({
          type: 'table',
          align: delimiter.map(alignOf),
          head: head.map((cell) => parseInline(cell)),
          rows,
          line: at,
        });
        continue;
      }
    }

    const paragraph: Line[] = [];
    let level: 1 | 2 | null = null;
    while (i < lines.length) {
      const current = lineAt(i);
      if (isBlank(current)) break;
      if (paragraph.length) {
        const setext = SETEXT.exec(current);
        if (setext) {
          level = setext[1]?.startsWith('=') ? 1 : 2;
          i++;
          break;
        }
        if (interrupts(current)) break;
      }
      paragraph.push({ text: current, at: lines[i]?.at ?? 0 });
      i++;
    }
    blocks.push(
      level
        ? { type: 'heading', level, children: inlineOf(paragraph), line: at }
        : { type: 'paragraph', children: inlineOf(paragraph), line: at },
    );
  }
  return blocks;
}

/** A list starting at line `start`, with whatever is nested under each item. */
function parseList(
  lines: Line[],
  start: number,
  footnotes: Footnote[],
): { block: Block & { type: 'list' }; next: number } {
  const first = LIST_ITEM.exec(lines[start]?.text ?? '');
  const ordered = /\d/.test(first?.[2] ?? '');
  const base = indentOf(first?.[1] ?? '');
  const items: ListItem[] = [];
  let i = start;

  while (i < lines.length) {
    const text = lines[i]?.text ?? '';
    const item = LIST_ITEM.exec(text);
    if (!item || indentOf(item[1] ?? '') > base + 1) break;
    if (/\d/.test(item[2] ?? '') !== ordered) break;
    if (RULE.test(text)) break;

    const at = lines[i]?.at ?? 0;
    const marker = item[2] ?? '';
    const gap = Math.min(item[3]?.length ?? 1, 4);
    const width = base + marker.length + gap;
    let body = item[4] ?? '';
    let checked: boolean | null = null;
    let mark: string | null = null;
    const task = TASK.exec(body);
    if (task) {
      mark = task[1] ?? ' ';
      checked = mark !== ' ';
      body = task[2] ?? '';
    }

    const inner: Line[] = [{ text: body, at }];
    i++;
    while (i < lines.length) {
      const current = lines[i]?.text ?? '';
      if (isBlank(current)) {
        // Blank lines stay in the item only if more of it follows.
        let ahead = i + 1;
        while (ahead < lines.length && isBlank(lines[ahead]?.text ?? '')) ahead++;
        if (ahead >= lines.length || indentOf(lines[ahead]?.text ?? '') < width) break;
        inner.push({ text: '', at: lines[i]?.at ?? 0 });
        i++;
        continue;
      }
      const indent = indentOf(current);
      if (indent >= width) {
        inner.push({ text: dedent(current, width), at: lines[i]?.at ?? 0 });
      } else if (LIST_ITEM.test(current) && indent > base + 1) {
        // Indented less than the text above but more than this list: still nested.
        inner.push({ text: dedent(current, indent), at: lines[i]?.at ?? 0 });
      } else if (
        !LIST_ITEM.test(current) &&
        !interrupts(current) &&
        !isBlank(inner[inner.length - 1]?.text ?? '')
      ) {
        inner.push({ text: current.trim(), at: lines[i]?.at ?? 0 });
      } else {
        break;
      }
      i++;
    }
    items.push({ blocks: parseBlocks(inner, footnotes), checked, mark, line: at });

    // Blank lines between items don't end the list.
    let ahead = i;
    while (ahead < lines.length && isBlank(lines[ahead]?.text ?? '')) ahead++;
    if (ahead < lines.length && ahead !== i) {
      const next = LIST_ITEM.exec(lines[ahead]?.text ?? '');
      if (next && indentOf(next[1] ?? '') <= base + 1) i = ahead;
    }
  }

  return {
    block: {
      type: 'list',
      ordered,
      start: ordered ? Number.parseInt(first?.[2] ?? '1', 10) : 1,
      items,
      line: lines[start]?.at ?? 0,
    },
    next: i,
  };
}

export function parseNote(source: string): ParsedNote {
  const all = source
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const frontmatter = parseFrontmatter(all);
  const first = frontmatter ? frontmatter.endLine + 1 : 0;
  const lines = all.slice(first).map((text, index) => ({ text, at: index + first }));
  const footnotes: Footnote[] = [];
  const blocks = parseBlocks(lines, footnotes);
  return { frontmatter, blocks, footnotes };
}

const TASK_LINE = /^(\s*(?:>\s*)*(?:[-*+]|\d{1,9}[.)])\s+\[)(.)(\])/;

/** Ticks or unticks the checkbox on a source line, leaving all the rest as it was. */
export function toggleTask(source: string, line: number): string {
  const lines = source.split('\n');
  const text = lines[line];
  if (text === undefined) return source;
  const toggled = text.replace(TASK_LINE, (_, before: string, mark: string, after: string) => {
    return `${before}${mark === ' ' ? 'x' : ' '}${after}`;
  });
  if (toggled === text) return source;
  lines[line] = toggled;
  return lines.join('\n');
}

/** Folds a heading's words for comparing, as a link and the heading may differ in case or marks. */
export function headingKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

/** Whether a heading only says again what the note's name already says. */
export function repeatsTitle(heading: string, rel: string): boolean {
  const name = (rel.split('/').pop() ?? rel).replace(/\.md$/i, '');
  const key = headingKey(heading);
  return key !== '' && key === headingKey(name);
}

/**
 * The part of a note under a heading, up to the next heading as big or bigger.
 * Returns null when there's no such heading, so the embed can say so.
 */
export function sliceHeading(source: string, heading: string): string | null {
  const { blocks } = parseNote(source);
  const wanted = headingKey(heading);
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const startIndex = blocks.findIndex(
    (block) => block.type === 'heading' && headingKey(plainText(block.children)) === wanted,
  );
  const start = blocks[startIndex];
  if (start?.type !== 'heading') return null;
  const end = blocks
    .slice(startIndex + 1)
    .find((block) => block.type === 'heading' && block.level <= start.level);
  return lines.slice(start.line, end?.line).join('\n');
}

/** The top-level block holding a "^id" marker, for a link or embed that names it. */
export function sliceBlock(source: string, id: string): string | null {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const marker = new RegExp(`[ \\t]\\^${id.replace(/[^A-Za-z0-9-]/g, '')}[ \\t]*$`);
  const line = lines.findIndex((text) => marker.test(text));
  if (line === -1) return null;
  const { blocks } = parseNote(source);
  let start = line;
  let end: number | undefined;
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    if (block && block.line <= line) {
      start = block.line;
      end = blocks[index + 1]?.line;
    }
  }
  return lines.slice(start, end).join('\n').trimEnd();
}
