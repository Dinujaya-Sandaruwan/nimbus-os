export interface TextChange {
  from: number;
  to: number;
  insert: string;
  /** On what the caret should follow: how much of the end of `insert` comes after it. */
  tail?: number;
}

/** Where a template is to go: the selection, and the code block it's in, if any. */
export interface TemplateSpot {
  from: number;
  to: number;
  code?: { from: number; to: number; closed: boolean } | null;
}

const FRONTMATTER = /^---\n(?:([\s\S]*?)\n)?---[ \t]*(?:\n|$)/;

/** A property's first line, with whatever's indented or listed under it. */
function properties(front: string): { key: string; text: string }[] {
  const found: { key: string; text: string }[] = [];
  for (const line of front.split('\n')) {
    const key = /^([^\s#:-][^:]*):/.exec(line)?.[1]?.trim();
    const last = found[found.length - 1];
    if (key) found.push({ key, text: line });
    else if (last) last.text += `\n${line}`;
  }
  return found;
}

const lineStart = (text: string, at: number) => text.lastIndexOf('\n', at - 1) + 1;

function lineEnd(text: string, at: number): number {
  const end = text.indexOf('\n', at);
  return end === -1 ? text.length : end;
}

/**
 * Where a template's text goes: over what's selected, or else by the caret, without
 * cutting the line it's on in two. Out of a code block, it follows the block, unless
 * the block never closes, when anything after it would still be code.
 */
function placeBody(note: string, spot: TemplateSpot, floor: number) {
  const { code } = spot;
  if (code) {
    const at = code.closed ? lineEnd(note, code.to) : lineStart(note, code.from);
    return { from: Math.max(at, floor), to: Math.max(at, floor) };
  }
  const from = Math.max(spot.from, floor);
  const to = Math.max(spot.to, floor);
  if (from !== to || from === lineStart(note, from)) return { from, to };
  const end = lineEnd(note, from);
  return { from: end, to: end };
}

/**
 * What putting a template into a note changes. A template's properties join the
 * note's own at the top, those it already has staying as they are, as Obsidian does,
 * and the rest goes on lines of its own by the caret, outside the properties.
 */
export function templateChanges(note: string, at: TemplateSpot, rendered: string): TextChange[] {
  const template = FRONTMATTER.exec(rendered);
  const own = FRONTMATTER.exec(note);
  const changes: TextChange[] = [];

  if (template?.[1]) {
    if (own) {
      const has = new Set(properties(own[1] ?? '').map(({ key }) => key));
      const added = properties(template[1]).filter(({ key }) => !has.has(key));
      if (added.length) {
        const closing = own[0].lastIndexOf('---');
        const insert = `${added.map((property) => property.text).join('\n')}\n`;
        changes.push({ from: closing, to: closing, insert });
      }
    } else {
      changes.push({ from: 0, to: 0, insert: `---\n${template[1]}\n---\n` });
    }
  }

  const body = template ? rendered.slice(template[0].length) : rendered;
  if (body) {
    const { from, to } = placeBody(note, at, own?.[0].length ?? 0);
    const before = from > 0 && note[from - 1] !== '\n' ? '\n' : '';
    const after = to < note.length && note[to] !== '\n' && !body.endsWith('\n') ? '\n' : '';
    changes.push({ from, to, insert: before + body + after, tail: after.length });
  }
  return changes;
}

export function applyChanges(text: string, changes: readonly TextChange[]): string {
  let result = '';
  let done = 0;
  for (const change of changes.toSorted((a, b) => a.from - b.from)) {
    result += text.slice(done, change.from) + change.insert;
    done = change.to;
  }
  return result + text.slice(done);
}
