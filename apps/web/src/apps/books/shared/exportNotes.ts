/** Writes a book's highlights and notes as Markdown. */
import type { Bookmark, Highlight } from './types';

function quote(text: string): string {
  return text
    .trim()
    .split(/\n+/)
    .map((line) => `> ${line.trim()}`)
    .join('\n');
}

export function notesToMarkdown(
  book: { title: string; author?: string },
  highlights: Highlight[],
  bookmarks: Bookmark[] = [],
): string {
  const lines = [`# ${book.title}`];
  if (book.author) lines.push(`*${book.author}*`);
  const sorted = [...highlights].sort((a, b) => a.progress - b.progress);
  let label: string | null = null;
  if (sorted.length > 0) lines.push('', '## Highlights');
  for (const highlight of sorted) {
    if (highlight.label !== label) {
      label = highlight.label;
      lines.push('', `### ${label}`);
    }
    lines.push('', quote(highlight.text));
    if (highlight.note.trim()) lines.push('', highlight.note.trim());
  }
  if (bookmarks.length > 0) {
    lines.push('', '## Bookmarks', '');
    for (const mark of [...bookmarks].sort((a, b) => a.progress - b.progress)) {
      lines.push(`- ${mark.label} (${String(Math.round(mark.progress * 100))}%)`);
    }
  }
  return `${lines.join('\n')}\n`;
}

/** A file name from a title, safe on any file system. */
export function notesFileName(title: string): string {
  const safe = title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return `${safe || 'Book'} - Notes.md`;
}
