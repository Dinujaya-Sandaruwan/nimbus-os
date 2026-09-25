/**
 * A small Markdown parser for Notes: headings, paragraphs, lists (with
 * checkboxes), quotes, code blocks, rules, and inline emphasis, code and
 * links. It produces a tree, never HTML, so nothing can be injected.
 */

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'strong'; children: Inline[] }
  | { type: 'em'; children: Inline[] }
  | { type: 'strike'; children: Inline[] }
  | { type: 'code'; text: string }
  | { type: 'link'; href: string; children: Inline[] };

export interface ListItem {
  children: Inline[];
  /** null for plain items; otherwise whether the box is ticked. */
  checked: boolean | null;
  /** Source line, so a checkbox can be toggled in the text. */
  line: number;
}

export type Block =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: Inline[] }
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'list'; ordered: boolean; start: number; items: ListItem[] }
  | { type: 'quote'; children: Inline[] }
  | { type: 'code'; language: string; text: string }
  | { type: 'rule' };

/** Only web and mail links are followed; anything else stays text. */
export function safeHref(href: string): string | null {
  const trimmed = href.trim();
  return /^(https?:|mailto:)/i.test(trimmed) ? trimmed : null;
}

const INLINE =
  /(`[^`]+`)|(\*\*|__)(.+?)\2|(\*|_)(.+?)\4|~~(.+?)~~|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/;

export function parseInline(text: string): Inline[] {
  const result: Inline[] = [];
  let rest = text;
  while (rest) {
    const match = INLINE.exec(rest);
    if (!match) {
      result.push({ type: 'text', text: rest });
      break;
    }
    if (match.index > 0) result.push({ type: 'text', text: rest.slice(0, match.index) });
    const [whole, code, , strong, , em, strike, label, href, bare] = match;
    if (code) result.push({ type: 'code', text: code.slice(1, -1) });
    else if (strong !== undefined) result.push({ type: 'strong', children: parseInline(strong) });
    else if (em !== undefined) result.push({ type: 'em', children: parseInline(em) });
    else if (strike !== undefined) result.push({ type: 'strike', children: parseInline(strike) });
    else if (label !== undefined && href !== undefined) {
      const safe = safeHref(href);
      result.push(
        safe
          ? { type: 'link', href: safe, children: parseInline(label) }
          : { type: 'text', text: whole },
      );
    } else if (bare)
      result.push({ type: 'link', href: bare, children: [{ type: 'text', text: bare }] });
    rest = rest.slice(match.index + whole.length);
  }
  return result;
}

const LIST_ITEM = /^(\s*)([-*+]|(\d+)[.)])\s+(\[( |x|X)\]\s+)?(.*)$/;

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];

  const flush = () => {
    if (paragraph.length) {
      blocks.push({ type: 'paragraph', children: parseInline(paragraph.join(' ')) });
      paragraph = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (!line.trim()) {
      flush();
      continue;
    }

    const fence = /^```\s*(\S*)/.exec(line);
    if (fence) {
      flush();
      const code: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? '').startsWith('```')) code.push(lines[i++] ?? '');
      blocks.push({ type: 'code', language: fence[1] ?? '', text: code.join('\n') });
      continue;
    }

    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      flush();
      blocks.push({
        type: 'heading',
        level: (heading[1]?.length ?? 1) as 1 | 2 | 3 | 4 | 5 | 6,
        children: parseInline(heading[2] ?? ''),
      });
      continue;
    }

    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
      blocks.push({ type: 'rule' });
      continue;
    }

    if (/^>\s?/.test(line)) {
      flush();
      const quote: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i] ?? '')) {
        quote.push((lines[i] ?? '').replace(/^>\s?/, ''));
        i++;
      }
      i--;
      blocks.push({ type: 'quote', children: parseInline(quote.join(' ')) });
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item) {
      flush();
      const ordered = item[3] !== undefined;
      const list: Block & { type: 'list' } = {
        type: 'list',
        ordered,
        start: ordered ? Number(item[3]) : 1,
        items: [],
      };
      while (i < lines.length) {
        const next = LIST_ITEM.exec(lines[i] ?? '');
        if (!next || (next[3] !== undefined) !== ordered) break;
        list.items.push({
          children: parseInline(next[6] ?? ''),
          checked: next[5] === undefined ? null : next[5].toLowerCase() === 'x',
          line: i,
        });
        i++;
      }
      i--;
      blocks.push(list);
      continue;
    }

    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

/** Flips the checkbox on a source line ("- [ ]" ⇄ "- [x]"). */
export function toggleCheckbox(source: string, line: number): string {
  const lines = source.split('\n');
  const text = lines[line];
  if (text === undefined) return source;
  lines[line] = text.replace(/\[( |x|X)\]/, (box) => (box === '[ ]' ? '[x]' : '[ ]'));
  return lines.join('\n');
}
