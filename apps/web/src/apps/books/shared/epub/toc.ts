/**
 * The table of contents, from the EPUB 3 navigation document or the older
 * NCX, whichever actually leads somewhere. A book with neither gets one built
 * from its chapters' headings by the caller.
 */
import { attrLocal, byLocal, collapseSpace, parseXml } from './markup';
import { resolveHref } from './paths';

export interface TocEntry {
  id: string;
  label: string;
  /** Index into the reading order. */
  spine: number;
  fragment: string | null;
  depth: number;
  children: TocEntry[];
}

type SpineLookup = (path: string) => number;

const typeOf = (el: Element) => attrLocal(el, 'type') ?? '';

function directChild(parent: Element, name: string): Element | null {
  return [...parent.children].find((el) => el.localName.toLowerCase() === name) ?? null;
}

function navItems(
  list: Element,
  base: string,
  lookup: SpineLookup,
  depth: number,
  counter: { n: number },
): TocEntry[] {
  const entries: TocEntry[] = [];
  for (const li of list.children) {
    if (li.localName.toLowerCase() !== 'li') continue;
    const link = directChild(li, 'a') ?? directChild(li, 'span');
    const nested = directChild(li, 'ol') ?? directChild(li, 'ul');
    const children = nested ? navItems(nested, base, lookup, depth + 1, counter) : [];
    const href = link?.getAttribute('href');
    const target = href ? resolveHref(base, href) : null;
    const spine = target ? lookup(target.path) : -1;
    if (spine >= 0) {
      entries.push({
        id: `toc-${counter.n++}`,
        label: collapseSpace(link?.textContent) || `Section ${spine + 1}`,
        spine,
        fragment: target?.fragment ?? null,
        depth,
        children,
      });
    } else if (link && children[0]) {
      // A heading with no page of its own leads to its first child.
      const first = children[0];
      entries.push({
        id: `toc-${counter.n++}`,
        label: collapseSpace(link.textContent) || first.label,
        spine: first.spine,
        fragment: first.fragment,
        depth,
        children,
      });
    } else {
      entries.push(...children);
    }
  }
  return entries;
}

export function parseNav(source: string, base: string, lookup: SpineLookup): TocEntry[] {
  const doc = parseXml(source);
  const navs = byLocal(doc, 'nav');
  const nav = navs.find((el) => typeOf(el).split(/\s+/).includes('toc')) ?? navs[0];
  const list = nav ? (byLocal(nav, 'ol')[0] ?? byLocal(nav, 'ul')[0]) : undefined;
  return list ? navItems(list, base, lookup, 0, { n: 0 }) : [];
}

function ncxItems(
  parent: Element,
  base: string,
  lookup: SpineLookup,
  depth: number,
  counter: { n: number },
): TocEntry[] {
  const entries: TocEntry[] = [];
  for (const point of parent.children) {
    if (point.localName.toLowerCase() !== 'navpoint') continue;
    const label = directChild(point, 'navlabel');
    const content = directChild(point, 'content');
    const children = ncxItems(point, base, lookup, depth + 1, counter);
    const src = content ? attrLocal(content, 'src') : null;
    const target = src ? resolveHref(base, src) : null;
    const spine = target ? lookup(target.path) : -1;
    if (spine >= 0) {
      entries.push({
        id: `toc-${counter.n++}`,
        label: collapseSpace(label?.textContent) || `Section ${spine + 1}`,
        spine,
        fragment: target?.fragment ?? null,
        depth,
        children,
      });
    } else {
      entries.push(...children);
    }
  }
  return entries;
}

export function parseNcx(source: string, base: string, lookup: SpineLookup): TocEntry[] {
  const map = byLocal(parseXml(source), 'navMap')[0];
  return map ? ncxItems(map, base, lookup, 0, { n: 0 }) : [];
}

export function flattenToc(entries: TocEntry[]): TocEntry[] {
  return entries.flatMap((entry) => [entry, ...flattenToc(entry.children)]);
}

/** A chapter's own name for itself, for books with no table of contents. */
export function headingOf(doc: Document): string | null {
  const heading = doc.querySelector('h1, h2, h3');
  return collapseSpace(heading?.textContent) || collapseSpace(doc.title) || null;
}
