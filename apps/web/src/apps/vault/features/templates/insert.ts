export interface TextChange {
  from: number;
  to: number;
  insert: string;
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

/**
 * What putting a template into a note changes. A template's properties join the
 * note's own at the top, those it already has staying as they are, as Obsidian does,
 * and the rest goes at the caret, which can't be inside the properties.
 */
export function templateChanges(
  note: string,
  at: { from: number; to: number },
  rendered: string,
  { ownLine = false }: { ownLine?: boolean } = {},
): TextChange[] {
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
    const floor = own?.[0].length ?? 0;
    const from = Math.max(at.from, floor);
    const needsLine = ownLine && from > 0 && note[from - 1] !== '\n';
    changes.push({
      from,
      to: Math.max(at.to, floor),
      insert: needsLine ? `\n${body}` : body,
    });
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
