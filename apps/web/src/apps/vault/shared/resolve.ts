/**
 * Turning what a link says into the file it means. Obsidian lets a link name
 * a note by its bare name, a path from the vault's root or a relative path,
 * so the same rules apply here, and a tie goes the same way: a file beside the
 * linking note, else the one nearest the root.
 */

export const stripNote = (path: string) => path.replace(/\.md$/i, '');

/** A path's last part. */
export const fileName = (rel: string) => rel.slice(rel.lastIndexOf('/') + 1);

/** The folder a vault path is in; '' for the root. */
export const folderOf = (rel: string) => {
  const at = rel.lastIndexOf('/');
  return at === -1 ? '' : rel.slice(0, at);
};

/** Where a path ends up once a file, or a folder it may be inside, has moved. */
export const movedPath = (path: string, from: string, to: string) =>
  path === from ? to : path.startsWith(`${from}/`) ? to + path.slice(from.length) : path;

export const isNote = (rel: string) => /\.md$/i.test(rel);

/** A note's name for showing: no folder and no ".md". */
export const noteTitle = (rel: string) => stripNote(fileName(rel));

const compareDepth = (a: string, b: string) =>
  a.split('/').length - b.split('/').length || a.length - b.length || (a < b ? -1 : 1);

/** Tidies "a/../b/./c" against a folder; null when it climbs out of the vault. */
function collapse(folder: string, target: string): string | null {
  const parts = folder ? folder.split('/') : [];
  for (const part of target.split('/')) {
    if (part === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else if (part && part !== '.') {
      parts.push(part);
    }
  }
  return parts.join('/');
}

export class Resolver {
  /** Lower-cased full vault paths, without ".md" on notes. */
  private readonly exact = new Map<string, string>();
  /** Lower-cased bare names, without ".md" on notes; every file having that name. */
  private readonly byName = new Map<string, string[]>();

  /** `files` are paths relative to the vault's root. */
  constructor(files: Iterable<string>) {
    for (const rel of files) {
      const key = (isNote(rel) ? stripNote(rel) : rel).toLowerCase();
      // A note and an attachment that share a key: the note wins, a link means it.
      if (!this.exact.has(key) || isNote(rel)) this.exact.set(key, rel);
      const name = fileName(key);
      const named = this.byName.get(name);
      if (named) named.push(rel);
      else this.byName.set(name, [rel]);
    }
  }

  /** The vault path a link in `from` means, or null if nothing matches. */
  resolve(target: string, from: string): string | null {
    const wanted = target.replace(/\\/g, '/').trim();
    if (!wanted) return from;
    const key = stripNote(wanted).toLowerCase();

    if (key.startsWith('./') || key.startsWith('../')) {
      const collapsed = collapse(folderOf(from).toLowerCase(), key);
      return collapsed === null ? null : (this.exact.get(collapsed) ?? null);
    }
    if (key.startsWith('/')) return this.exact.get(key.slice(1)) ?? null;

    const direct = this.exact.get(key);
    if (key.includes('/')) {
      if (direct) return direct;
      // A partial path: "Sub/Note" finds "Area/Sub/Note".
      const name = fileName(key);
      const suffix = `/${key}`;
      const matches = (this.byName.get(name) ?? []).filter((rel) => {
        const candidate = (isNote(rel) ? stripNote(rel) : rel).toLowerCase();
        return candidate.endsWith(suffix);
      });
      return this.closest(matches, from);
    }

    // A bare name: the file at the root is just one of the candidates.
    const named = this.byName.get(key);
    return named ? this.closest(named, from) : (direct ?? null);
  }

  private closest(candidates: string[], from: string): string | null {
    if (candidates.length < 2) return candidates[0] ?? null;
    const folder = folderOf(from);
    const beside = candidates.filter((rel) => folderOf(rel) === folder);
    const pool = beside.length ? beside : candidates;
    return [...pool].sort(compareDepth)[0] ?? null;
  }
}

/**
 * A folder's name to read rather than to sort by: vaults prefix folders with
 * backticks to order them, which is noise anywhere but the tree.
 */
export const quietName = (name: string): string => name.replaceAll('`', '').trim() || name;

/** A whole folder path, said quietly. */
export const quietPath = (path: string): string => path.split('/').map(quietName).join(' / ');
