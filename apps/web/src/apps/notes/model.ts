/**
 * Notes are Markdown files in ~/Notes, named after their first line, so
 * they can be edited from the Terminal or Editor too.
 */

export const NOTES_FOLDER = 'Notes';
export const UNTITLED = 'New Note';

/** Strips Markdown markers that should not show in a title or preview. */
function plainLine(line: string): string {
  return line
    .replace(/^\s*(#{1,6}\s+|>\s?|[-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+)/, '')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .trim();
}

export function titleOf(text: string): string {
  for (const line of text.split('\n')) {
    const plain = plainLine(line);
    if (plain) return plain.slice(0, 120);
  }
  return UNTITLED;
}

/** The first lines after the title, for the list. */
export function snippetOf(text: string): string {
  const lines = text.split('\n').map(plainLine).filter(Boolean);
  return lines.slice(1).join(' ').slice(0, 140);
}

/** A file name for a title: no path separators or awkward characters. */
export function fileNameFor(title: string, taken: Iterable<string>): string {
  // Control characters become spaces (a regex range for them is not allowed).
  const printable = title.replace(/[\s\S]/g, (char) => (char.charCodeAt(0) < 32 ? ' ' : char));
  const clean =
    printable
      .replace(/[/\\:*?"<>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[.\s]+|[.\s]+$/g, '')
      .slice(0, 60)
      .trim() || UNTITLED;
  const names = new Set([...taken].map((n) => n.toLowerCase()));
  let candidate = `${clean}.md`;
  for (let n = 2; names.has(candidate.toLowerCase()); n++) candidate = `${clean} ${n}.md`;
  return candidate;
}

export function isNoteFile(name: string): boolean {
  return /\.(md|markdown|txt)$/i.test(name) && !name.startsWith('.');
}

/** "Today", "Yesterday", "Previous 7 Days", "Previous 30 Days" or the month. */
export function groupLabel(time: number, now = Date.now()): string {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const day = 86_400_000;
  const today = startOfToday.getTime();
  if (time >= today) return 'Today';
  if (time >= today - day) return 'Yesterday';
  if (time >= today - 7 * day) return 'Previous 7 Days';
  if (time >= today - 30 * day) return 'Previous 30 Days';
  return new Date(time).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

/** Wraps the selection in a Markdown marker, or inserts a line prefix. */
export function applyFormat(
  text: string,
  selection: { start: number; end: number },
  format: 'bold' | 'italic' | 'strike' | 'code' | 'heading' | 'list' | 'checklist' | 'quote',
): { text: string; start: number; end: number } {
  const wrap = { bold: '**', italic: '_', strike: '~~', code: '`' } as const;
  if (format in wrap) {
    const marker = wrap[format as keyof typeof wrap];
    const inner = text.slice(selection.start, selection.end) || 'text';
    const next = `${text.slice(0, selection.start)}${marker}${inner}${marker}${text.slice(selection.end)}`;
    return {
      text: next,
      start: selection.start + marker.length,
      end: selection.start + marker.length + inner.length,
    };
  }
  const prefix = { heading: '## ', list: '- ', checklist: '- [ ] ', quote: '> ' }[
    format as 'heading' | 'list' | 'checklist' | 'quote'
  ];
  const lineStart = text.lastIndexOf('\n', selection.start - 1) + 1;
  const rest = text.slice(lineStart);
  // Toggle: remove the prefix if the line already has it.
  if (rest.startsWith(prefix)) {
    return {
      text: text.slice(0, lineStart) + rest.slice(prefix.length),
      start: Math.max(lineStart, selection.start - prefix.length),
      end: Math.max(lineStart, selection.end - prefix.length),
    };
  }
  return {
    text: text.slice(0, lineStart) + prefix + rest,
    start: selection.start + prefix.length,
    end: selection.end + prefix.length,
  };
}
