/** The vault's web of links and tags, worked out from every note's facts. */
import type { NoteFacts, NoteLink } from './markdown/facts';
import { isNote, Resolver } from './resolve';

export interface Backlink {
  from: string;
  link: NoteLink;
}

export interface OutgoingLink {
  link: NoteLink;
  /** The file it reaches, or null when it doesn't exist yet. */
  to: string | null;
}

export interface LinkGraph {
  outgoing: ReadonlyMap<string, OutgoingLink[]>;
  backlinks: ReadonlyMap<string, Backlink[]>;
  /** Links to names nothing has, lower-cased name to how it's written and who links it. */
  unresolved: ReadonlyMap<string, { target: string; from: Set<string> }>;
  /** Each tag to the notes that have it, itself or under it. */
  tags: ReadonlyMap<string, ReadonlySet<string>>;
}

export function buildLinkGraph(
  files: Iterable<string>,
  facts: ReadonlyMap<string, NoteFacts>,
): LinkGraph {
  const resolver = new Resolver(files);
  const outgoing = new Map<string, OutgoingLink[]>();
  const backlinks = new Map<string, Backlink[]>();
  const unresolved = new Map<string, { target: string; from: Set<string> }>();
  const tags = new Map<string, Set<string>>();

  for (const [rel, noteFacts] of facts) {
    const out: OutgoingLink[] = [];
    for (const link of noteFacts.links) {
      const to = resolver.resolve(link.target, rel);
      out.push({ link, to });
      if (to) {
        if (to === rel) continue;
        const list = backlinks.get(to);
        if (list) list.push({ from: rel, link });
        else backlinks.set(to, [{ from: rel, link }]);
      } else {
        const key = link.target.toLowerCase();
        const known = unresolved.get(key);
        if (known) known.from.add(rel);
        else unresolved.set(key, { target: link.target, from: new Set([rel]) });
      }
    }
    outgoing.set(rel, out);

    for (const tag of noteFacts.tags) {
      // "a/b" is also an "a": a parent tag counts everything under it.
      const parts = tag.split('/');
      for (let depth = 1; depth <= parts.length; depth++) {
        const name = parts.slice(0, depth).join('/').toLowerCase();
        const set = tags.get(name);
        if (set) set.add(rel);
        else tags.set(name, new Set([rel]));
      }
    }
  }
  return { outgoing, backlinks, unresolved, tags };
}

export interface TagNode {
  /** The whole tag, e.g. "area/work". */
  tag: string;
  /** The last part, e.g. "work". */
  label: string;
  count: number;
  children: TagNode[];
}

export function tagTree(tags: ReadonlyMap<string, ReadonlySet<string>>): TagNode[] {
  const roots: TagNode[] = [];
  const byName = new Map<string, TagNode>();
  for (const name of [...tags.keys()].sort()) {
    const at = name.lastIndexOf('/');
    const node: TagNode = {
      tag: name,
      label: name.slice(at + 1),
      count: tags.get(name)?.size ?? 0,
      children: [],
    };
    byName.set(name, node);
    const parent = at === -1 ? null : byName.get(name.slice(0, at));
    (parent ? parent.children : roots).push(node);
  }
  return roots;
}

/** Notes only: attachments aren't places in the graph or the switcher. */
export const notesOf = (files: Iterable<string>) => [...files].filter(isNote);
