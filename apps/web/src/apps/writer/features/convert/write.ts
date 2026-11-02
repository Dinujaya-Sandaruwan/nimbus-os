import type { Mark, Node as PMNode } from 'prosemirror-model';

import { docAttrs } from '../../shared/model/document';
import { listLevel, ListCounter } from '../../shared/model/numbering';
import type { Numbering, NumRef, ParaProps } from '../../shared/model/types';

const encoder = new TextEncoder();

const numOf = (node: PMNode) => node.attrs.num as NumRef | null;
const styleOf = (node: PMNode) => String(node.attrs.style ?? 'Normal');
const headingLevel = (node: PMNode) => {
  const level = /^Heading([1-6])$/.exec(styleOf(node))?.[1];
  return level ? Number(level) : styleOf(node) === 'Title' ? 1 : 0;
};
const isOrdered = (numbering: Numbering, ref: NumRef) =>
  listLevel(numbering, ref)?.format !== 'bullet';

/* ------------------------------------ Plain text ------------------------------------ */

function textOf(block: PMNode): string {
  let text = '';
  block.forEach((child) => {
    text += child.isText
      ? (child.text ?? '')
      : child.type.name === 'hard_break'
        ? '\n'
        : child.type.name === 'tab'
          ? '\t'
          : child.textContent;
  });
  return text;
}

/** The document's words, with list markers typed out and table cells a tab apart. */
export function documentToText(doc: PMNode): string {
  const counter = new ListCounter(docAttrs(doc).numbering);
  const lines: string[] = [];
  const walk = (node: PMNode) => {
    if (node.isTextblock) {
      const marker = counter.next(numOf(node));
      lines.push(
        (marker ? `${'\t'.repeat(numOf(node)?.level ?? 0)}${marker}\t` : '') + textOf(node),
      );
    } else if (node.type.name === 'table_row') {
      const cells: string[] = [];
      node.forEach((cell) => {
        const inner: string[] = [];
        cell.forEach((block) => inner.push(block.textContent));
        cells.push(inner.join(' '));
      });
      lines.push(cells.join('\t'));
    } else {
      node.forEach(walk);
    }
  };
  walk(doc);
  return `${lines.join('\n')}\n`;
}

/* --------------------------------------- HTML --------------------------------------- */

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function openMark(mark: Mark): [string, string] | null {
  switch (mark.type.name) {
    case 'bold':
      return ['<strong>', '</strong>'];
    case 'italic':
      return ['<em>', '</em>'];
    case 'underline':
      return ['<u>', '</u>'];
    case 'strike':
      return ['<s>', '</s>'];
    case 'vert_align':
      return mark.attrs.value === 'superscript' ? ['<sup>', '</sup>'] : ['<sub>', '</sub>'];
    case 'link': {
      const href = String(mark.attrs.href ?? '');
      return href ? [`<a href="${escapeHtml(href)}">`, '</a>'] : null;
    }
    case 'color':
      return /^#[0-9a-f]{6}$/i.test(String(mark.attrs.value))
        ? [`<span style="color:${String(mark.attrs.value)}">`, '</span>']
        : null;
    default:
      return null;
  }
}

function inlineHtml(block: PMNode): string {
  let html = '';
  block.forEach((child) => {
    let piece: string;
    if (child.isText) piece = escapeHtml(child.text ?? '');
    else if (child.type.name === 'hard_break') piece = '<br>';
    else if (child.type.name === 'tab') piece = '&emsp;';
    else if (child.type.name === 'image') {
      const { src, alt, width, height } = child.attrs as {
        src: string;
        alt: string;
        width: number | null;
        height: number | null;
      };
      const size =
        width && height
          ? ` width="${String(Math.round((width * 96) / 72))}" height="${String(Math.round((height * 96) / 72))}"`
          : '';
      piece = `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${size}>`;
    } else piece = escapeHtml(child.textContent);
    for (const mark of child.marks) {
      const pair = openMark(mark);
      if (pair) piece = pair[0] + piece + pair[1];
    }
    html += piece;
  });
  return html;
}

function alignStyle(node: PMNode): string {
  const { align } = node.attrs.props as ParaProps;
  if (!align || align === 'left') return '';
  return ` style="text-align:${align}"`;
}

function blocksHtml(parent: PMNode, numbering: Numbering): string {
  const out: string[] = [];
  // The lists open at the moment, deepest last.
  const open: string[] = [];
  const closeTo = (depth: number) => {
    while (open.length > depth) out.push(`</li></${open.pop() ?? 'ul'}>`);
  };
  parent.forEach((node) => {
    const num = node.type.name === 'paragraph' ? numOf(node) : null;
    if (num) {
      const depth = num.level + 1;
      closeTo(depth);
      const tag = isOrdered(numbering, num) ? 'ol' : 'ul';
      if (open.length === depth) out.push('</li>');
      while (open.length < depth) {
        open.push(tag);
        out.push(`<${tag}>`);
      }
      out.push(`<li${alignStyle(node)}>${inlineHtml(node)}`);
      return;
    }
    closeTo(0);
    if (node.type.name === 'paragraph') {
      const level = headingLevel(node);
      const inner = inlineHtml(node);
      if (level) out.push(`<h${String(level)}${alignStyle(node)}>${inner}</h${String(level)}>`);
      else if (styleOf(node) === 'Quote' || styleOf(node) === 'IntenseQuote')
        out.push(`<blockquote>${inner}</blockquote>`);
      else out.push(`<p${alignStyle(node)}>${inner || '<br>'}</p>`);
    } else if (node.type.name === 'table') {
      const rows: string[] = [];
      node.forEach((row) => {
        const header = row.attrs.header === true;
        const cells: string[] = [];
        row.forEach((cell) => {
          const tag = header ? 'th' : 'td';
          const span =
            (cell.attrs.colspan as number) > 1 ? ` colspan="${String(cell.attrs.colspan)}"` : '';
          const rows =
            (cell.attrs.rowspan as number) > 1 ? ` rowspan="${String(cell.attrs.rowspan)}"` : '';
          cells.push(`<${tag}${span}${rows}>${blocksHtml(cell, numbering)}</${tag}>`);
        });
        rows.push(`<tr>${cells.join('')}</tr>`);
      });
      out.push(`<table>${rows.join('\n')}</table>`);
    } else if (node.isBlock && node.isLeaf) {
      if (node.type.name === 'page_break') out.push('<hr>');
    } else if (node.isBlock) {
      out.push(blocksHtml(node, numbering));
    }
  });
  closeTo(0);
  return out.join('\n');
}

const PAGE_CSS = `body{max-width:46em;margin:2em auto;padding:0 1em;font:11pt/1.5 Calibri,Carlito,sans-serif;color:#222}
table{border-collapse:collapse;margin:1em 0}td,th{border:1px solid #999;padding:.3em .6em;vertical-align:top}th{background:#eee;text-align:left}
td>p,th>p{margin:0}img{max-width:100%;height:auto}blockquote{margin:1em 2em;font-style:italic;color:#555}`;

/** A web page of the document: its structure and emphasis, for reading in any browser. */
export function documentToHtml(doc: PMNode): string {
  const { numbering, properties } = docAttrs(doc);
  const title = escapeHtml(properties.title ?? 'Document');
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>${PAGE_CSS}</style>
</head>
<body>
${blocksHtml(doc, numbering)}
</body>
</html>
`;
}

/* -------------------------------------- Markdown ------------------------------------- */

const escapeMarkdown = (text: string) => text.replace(/([\\`*_[\]])/g, '\\$1');

function inlineMarkdown(block: PMNode): string {
  let out = '';
  block.forEach((child) => {
    let piece: string;
    if (child.isText) piece = escapeMarkdown(child.text ?? '');
    else if (child.type.name === 'hard_break') piece = '  \n';
    else if (child.type.name === 'tab') piece = ' ';
    else if (child.type.name === 'image') {
      piece = `![${escapeMarkdown(String(child.attrs.alt ?? ''))}](${String(child.attrs.src)})`;
    } else piece = escapeMarkdown(child.textContent);
    // Spaces can't sit just inside emphasis, so they go outside it.
    const lead = /^\s*/.exec(piece)?.[0] ?? '';
    const trail = /\s*$/.exec(piece.slice(lead.length))?.[0] ?? '';
    let core = piece.slice(lead.length, piece.length - trail.length);
    if (core) {
      for (const mark of child.marks) {
        if (mark.type.name === 'bold') core = `**${core}**`;
        else if (mark.type.name === 'italic') core = `*${core}*`;
        else if (mark.type.name === 'strike') core = `~~${core}~~`;
        else if (mark.type.name === 'link' && mark.attrs.href)
          core = `[${core}](${String(mark.attrs.href)})`;
      }
    }
    out += lead + core + trail;
  });
  return out;
}

function tableMarkdown(table: PMNode): string {
  const rows: string[] = [];
  table.forEach((row, _offset, index) => {
    const cells: string[] = [];
    row.forEach((cell) => {
      const inner: string[] = [];
      cell.forEach((block) => inner.push(inlineMarkdown(block).replace(/\|/g, '\\|')));
      // A header's cells are bold in the document, and a Markdown header is already.
      const text = inner.join(' ').replace(/\n/g, ' ');
      cells.push(index === 0 ? text.replace(/^\*\*(.*)\*\*$/, '$1') : text);
    });
    rows.push(`| ${cells.join(' | ')} |`);
    if (index === 0) rows.push(`|${cells.map(() => ' --- ').join('|')}|`);
  });
  return rows.join('\n');
}

/** The document as Markdown: headings, emphasis, lists, tables, quotes and pictures. */
export function documentToMarkdown(doc: PMNode): string {
  const { numbering } = docAttrs(doc);
  const counts = new ListCounter(numbering);
  const out: string[] = [];
  let inList = false;
  const walk = (parent: PMNode) => {
    parent.forEach((node) => {
      if (node.type.name === 'paragraph') {
        const num = numOf(node);
        const text = inlineMarkdown(node);
        if (num) {
          counts.next(num);
          const marker = isOrdered(numbering, num) ? `${String(counts.value ?? 1)}.` : '-';
          const line = `${'    '.repeat(num.level)}${marker} ${text}`;
          // Consecutive items make one list, with no blank line between.
          if (inList) out.push(`${out.pop() ?? ''}\n${line}`);
          else out.push(line);
          inList = true;
          return;
        }
        inList = false;
        const level = headingLevel(node);
        if (level) out.push(`${'#'.repeat(level)} ${text}`);
        else if (styleOf(node) === 'Quote' || styleOf(node) === 'IntenseQuote')
          out.push(`> ${text}`);
        else if (text.trim()) out.push(text);
      } else if (node.type.name === 'table') {
        inList = false;
        out.push(tableMarkdown(node));
      } else if (node.isBlock && !node.isLeaf) {
        walk(node);
      } else if (node.type.name === 'page_break') {
        inList = false;
        out.push('---');
      }
    });
  };
  walk(doc);
  return `${out.join('\n\n')}\n`;
}

/** What File › Export offers besides a PDF, with how each is written. */
export const EXPORTS = [
  {
    id: 'html',
    label: 'Web Page',
    extension: 'html',
    points: [
      'A page any web browser can show, with the pictures inside it',
      'Keeps headings, emphasis, lists and tables; the page layout is left to whoever opens it',
    ],
    write: (doc: PMNode) => encoder.encode(documentToHtml(doc)),
  },
  {
    id: 'text',
    label: 'Plain Text',
    extension: 'txt',
    points: [
      'Only the words, which anything can open',
      'Formatting and pictures are left out; list markers are typed out and table cells are a tab apart',
    ],
    write: (doc: PMNode) => encoder.encode(documentToText(doc)),
  },
  {
    id: 'markdown',
    label: 'Markdown',
    extension: 'md',
    points: [
      'Plain text with its headings, emphasis, lists and tables marked up',
      'For web sites, wikis and code repositories',
    ],
    write: (doc: PMNode) => encoder.encode(documentToMarkdown(doc)),
  },
] as const;
