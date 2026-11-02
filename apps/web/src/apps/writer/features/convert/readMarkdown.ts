import type { Node as PMNode } from 'prosemirror-model';

import { htmlToDocument } from './readHtml';
import { decodeText } from './readText';

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Markdown's inline formatting as HTML: code first, since nothing inside it is formatting. */
export function inlineMarkdown(text: string): string {
  const codes: string[] = [];
  const held = text
    .replace(/\\([\\`*_{}[\]()#+\-.!~|])/g, (_, c: string) => {
      codes.push(escapeHtml(c));
      return `\u0000${String(codes.length - 1)}\u0000`;
    })
    .replace(/`([^`]+)`/g, (_, code: string) => {
      codes.push(`<code>${escapeHtml(code)}</code>`);
      return `\u0000${String(codes.length - 1)}\u0000`;
    });
  const html = escapeHtml(held)
    .replace(/!\[([^\]]*)\]\((data:image\/[^)\s]+)\)/g, '<img alt="$1" src="$2">')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\(((?:https?:|mailto:)[^)\s]+)[^)]*\)/g, '<a href="$2">$1</a>')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, '<strong>$2</strong>')
    .replace(/(^|[^\w*])\*(?=\S)(.+?)(?<=\S)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/(^|\W)_(?=\S)(.+?)(?<=\S)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>');
  // eslint-disable-next-line no-control-regex
  return html.replace(/\u0000(\d+)\u0000/g, (_, index: string) => codes[Number(index)] ?? '');
}

const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

const cellsOf = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim());

/** Lists, nested by indent, from their consecutive lines. */
function listHtml(lines: readonly string[]): string {
  let html = '';
  const open: { indent: number; tag: string }[] = [];
  for (const line of lines) {
    const item = LIST_ITEM.exec(line);
    if (!item) continue;
    const indent = (item[1] ?? '').replace(/\t/g, '    ').length;
    const tag = /\d/.test(item[2] ?? '') ? 'ol' : 'ul';
    while (open.length && (open[open.length - 1]?.indent ?? 0) > indent) {
      html += `</li></${open.pop()?.tag ?? 'ul'}>`;
    }
    const current = open[open.length - 1];
    if (!current || current.indent < indent) {
      html += `<${tag}>`;
      open.push({ indent, tag });
    } else {
      html += '</li>';
    }
    html += `<li>${inlineMarkdown(item[3] ?? '')}`;
  }
  while (open.length) html += `</li></${open.pop()?.tag ?? 'ul'}>`;
  return html;
}

/** Common Markdown, tables included, as HTML: what Writer reads it through. */
export function markdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let at = 0;
  while (at < lines.length) {
    const line = lines[at] ?? '';
    const fence = /^\s*(```+|~~~+)/.exec(line);
    if (fence) {
      const code: string[] = [];
      at += 1;
      while (at < lines.length && !(lines[at] ?? '').trim().startsWith(fence[1] ?? '')) {
        code.push(lines[at] ?? '');
        at += 1;
      }
      at += 1;
      out.push(`<pre>${escapeHtml(code.join('\n'))}</pre>`);
      continue;
    }
    if (!line.trim()) {
      at += 1;
      continue;
    }
    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      const level = String(heading[1]?.length);
      out.push(`<h${level}>${inlineMarkdown(heading[2] ?? '')}</h${level}>`);
      at += 1;
      continue;
    }
    if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(line)) {
      out.push('<hr>');
      at += 1;
      continue;
    }
    if (line.includes('|') && TABLE_RULE.test(lines[at + 1] ?? '')) {
      const head = cellsOf(line).map((cell) => `<th>${inlineMarkdown(cell)}</th>`);
      const rows = [`<tr>${head.join('')}</tr>`];
      at += 2;
      while (at < lines.length && (lines[at] ?? '').includes('|')) {
        const cells = cellsOf(lines[at] ?? '').map((c) => `<td>${inlineMarkdown(c)}</td>`);
        rows.push(`<tr>${cells.join('')}</tr>`);
        at += 1;
      }
      out.push(`<table>${rows.join('')}</table>`);
      continue;
    }
    if (line.startsWith('>')) {
      const quote: string[] = [];
      while (at < lines.length && (lines[at] ?? '').startsWith('>')) {
        quote.push((lines[at] ?? '').replace(/^>\s?/, ''));
        at += 1;
      }
      out.push(`<blockquote>${markdownToHtml(quote.join('\n'))}</blockquote>`);
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const items: string[] = [];
      while (at < lines.length && LIST_ITEM.test(lines[at] ?? '')) {
        items.push(lines[at] ?? '');
        at += 1;
      }
      out.push(listHtml(items));
      continue;
    }
    // A paragraph runs until a blank line or what starts another kind of block.
    const paragraph: string[] = [];
    while (
      at < lines.length &&
      (lines[at] ?? '').trim() &&
      !/^(#{1,6}\s|>|\s*```|\s*~~~)/.test(lines[at] ?? '') &&
      !LIST_ITEM.test(lines[at] ?? '')
    ) {
      paragraph.push(lines[at] ?? '');
      at += 1;
    }
    // Setext headings: a line of = or - under the text.
    const last = paragraph[paragraph.length - 1] ?? '';
    if (/^=+\s*$/.test(last) || (paragraph.length > 1 && /^-+\s*$/.test(last))) {
      const level = last.startsWith('=') ? 1 : 2;
      out.push(
        `<h${String(level)}>${inlineMarkdown(paragraph.slice(0, -1).join(' '))}</h${String(level)}>`,
      );
    } else {
      out.push(`<p>${paragraph.map(inlineMarkdown).join(' ')}</p>`);
    }
  }
  return out.join('\n');
}

export const readMarkdown = (bytes: Uint8Array): Promise<PMNode> =>
  htmlToDocument(markdownToHtml(decodeText(bytes)));
