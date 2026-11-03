/**
 * Changing what links say after a file or folder has moved. Only the part naming
 * the file changes: a link's heading, block and alias stay exactly as written, and
 * a link goes on looking the way its author wrote it (bare name, path or relative).
 */
import { linkTarget } from '../../shared/markdown/inline';
import { fileName, folderOf, isNote, movedPath, type Resolver } from '../../shared/resolve';

export interface Move {
  from: string;
  to: string;
}

/** The files as they were and as they are now, which is what a link means in either. */
export interface MoveWorld {
  move: Move;
  before: Resolver;
  after: Resolver;
}

const FENCE = /^[\s>]*(`{3,}|~{3,})(.*)$/;
const SCHEME = /^[a-z][a-z0-9+.-]+:/i;

const stripNote = (path: string) => path.replace(/\.md$/i, '');

function relativePath(fromFolder: string, to: string): string {
  const from = fromFolder ? fromFolder.split('/') : [];
  const parts = to.split('/');
  let shared = 0;
  while (shared < from.length && shared < parts.length - 1 && from[shared] === parts[shared]) {
    shared++;
  }
  const climbs = from.length - shared;
  const rest = parts.slice(shared).join('/');
  return climbs ? `${'../'.repeat(climbs)}${rest}` : `./${rest}`;
}

/** What to write now for a link that said `target`, or null if it can stay as it is. */
export function restate(target: string, rel: string, world: MoveWorld): string | null {
  const { move, before, after } = world;
  const was = before.resolve(target, rel);
  if (was === null) return null;
  const wanted = movedPath(was, move.from, move.to);
  const home = movedPath(rel, move.from, move.to);
  if (after.resolve(target, home) === wanted) return null;

  const written = target.replace(/\\/g, '/');
  // A note's ".md" is optional in a link; an attachment's extension never is.
  const base = isNote(wanted) && !isNote(written) ? stripNote(wanted) : wanted;
  if (written.startsWith('./') || written.startsWith('../')) {
    return relativePath(folderOf(home), base);
  }
  if (written.startsWith('/')) return `/${base}`;
  if (!written.includes('/')) {
    const name = fileName(base);
    if (after.resolve(name, home) === wanted) return name;
  }
  return base;
}

function wikiLink(inner: string, rel: string, world: MoveWorld): string | null {
  const end = inner.search(/\\?\||#/);
  const head = end === -1 ? inner : inner.slice(0, end);
  const target = head.trim();
  if (!target) return null;
  const next = restate(target, rel, world);
  return next === null ? null : next + inner.slice(head.length);
}

const decodePath = (path: string) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

/** What can't sit bare in a link's brackets; letters of any alphabet can. */
const encodePath = (path: string) =>
  path.replace(/[% #?()]/g, (char) =>
    encodeURIComponent(char).replace('(', '%28').replace(')', '%29'),
  );

function markdownLink(href: string, angled: boolean, rel: string, world: MoveWorld): string | null {
  const hash = href.indexOf('#');
  const path = hash === -1 ? href : href.slice(0, hash);
  if (!path.trim() || SCHEME.test(path)) return null;
  const next = restate(decodePath(path).trim(), rel, world);
  if (next === null) return null;
  return (angled ? next : encodePath(next)) + (hash === -1 ? '' : href.slice(hash));
}

/** Goes through one line, past code spans, swapping the links that need it. */
function rewriteLine(line: string, rel: string, world: MoveWorld): string {
  let out = '';
  let copied = 0;
  let brackets = 0;
  let at = 0;
  while (at < line.length) {
    const char = line[at];
    if (char === '\\') {
      at += 2;
    } else if (char === '`') {
      let run = 1;
      while (line[at + run] === '`') run++;
      const fence = '`'.repeat(run);
      let close = line.indexOf(fence, at + run);
      // A longer run doesn't close it.
      while (close !== -1 && line[close + run] === '`') {
        while (line[close + run] === '`') close++;
        close = line.indexOf(fence, close + run);
      }
      at = close === -1 ? at + run : close + run;
    } else if (char === '[' && line[at + 1] === '[') {
      const close = line.indexOf(']]', at + 2);
      if (close === -1) {
        at += 2;
        continue;
      }
      const next = wikiLink(line.slice(at + 2, close), rel, world);
      if (next !== null) {
        out += line.slice(copied, at + 2) + next;
        copied = close;
      }
      at = close + 2;
    } else if (char === '[') {
      brackets++;
      at++;
    } else if (char === ']' && brackets > 0) {
      brackets--;
      const found = line[at + 1] === '(' ? linkTarget(line, at + 1) : null;
      if (!found) {
        at++;
        continue;
      }
      const angled = line[found.hrefFrom - 1] === '<';
      const next = markdownLink(found.href, angled, rel, world);
      if (next !== null) {
        out += line.slice(copied, found.hrefFrom) + next;
        copied = found.hrefTo;
      }
      at = found.end;
    } else {
      at++;
    }
  }
  return copied ? out + line.slice(copied) : line;
}

/** A note's text with its links put right; `rel` is where the note was before the move. */
export function rewriteLinks(text: string, rel: string, world: MoveWorld): string {
  let fence: string | null = null;
  return text
    .split('\n')
    .map((line) => {
      const marker = FENCE.exec(line);
      if (fence !== null) {
        const closes =
          marker?.[1]?.[0] === fence[0] &&
          (marker?.[1]?.length ?? 0) >= fence.length &&
          !marker?.[2]?.trim();
        if (closes) fence = null;
        return line;
      }
      // An opening backtick fence can't have backticks in its info string.
      if (marker?.[1] && !(marker[1].startsWith('`') && marker[2]?.includes('`'))) {
        fence = marker[1];
        return line;
      }
      return rewriteLine(line, rel, world);
    })
    .join('\n');
}
