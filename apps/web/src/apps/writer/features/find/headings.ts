import type { Node as PMNode } from 'prosemirror-model';

import { docAttrs } from '../../shared/model/document';
import { headingLevel } from '../../shared/model/resolve';
import type { ParaProps } from '../../shared/model/types';

import type { Match } from './search';

/** A heading as the Navigation pane lists it, with the section it heads. */
export interface OutlineHeading {
  /** Before the heading's paragraph. */
  pos: number;
  /** Where its section ends: at the next heading as high as it, or the document's end. */
  end: number;
  /** 1 to 9. */
  level: number;
  text: string;
}

/** The document's headings, in order; a heading with no text isn't one Word lists. */
export function outline(doc: PMNode): OutlineHeading[] {
  const { styles } = docAttrs(doc);
  const found: Omit<OutlineHeading, 'end'>[] = [];
  doc.forEach((node, pos) => {
    if (node.type.name !== 'paragraph') return;
    const attrs = node.attrs as { style: string; props: ParaProps };
    const level = headingLevel(styles, attrs.style, attrs.props);
    const text = node.textContent.trim();
    if (level && text) found.push({ pos, level, text });
  });
  return found.map((heading, index) => {
    const next = found.slice(index + 1).find((later) => later.level <= heading.level);
    return { ...heading, end: next?.pos ?? doc.content.size };
  });
}

/** Whether the heading at `index` has headings under it, to show or hide. */
export const hasSubheadings = (items: readonly OutlineHeading[], index: number): boolean =>
  (items[index + 1]?.level ?? 0) > (items[index]?.level ?? 9);

/**
 * The headings the pane shows, by index: those under a collapsed heading
 * are hidden, and so are those below the levels it's set to show.
 */
export function shownHeadings(
  items: readonly OutlineHeading[],
  collapsed: ReadonlySet<number>,
  maxLevel = 9,
): number[] {
  const shown: number[] = [];
  let hideBelow = Infinity;
  items.forEach((item, index) => {
    if (item.level > hideBelow) return;
    hideBelow = Infinity;
    if (item.level > maxLevel) return;
    shown.push(index);
    if (collapsed.has(index)) hideBelow = item.level;
  });
  return shown;
}

/** The heading whose section holds `pos`, by index, or -1 before the first. */
export function headingAt(items: readonly OutlineHeading[], pos: number): number {
  let found = -1;
  items.forEach((item, index) => {
    if (item.pos < pos) found = index;
  });
  return found;
}

/** The shown heading that stands for a hidden one: the nearest above it that's shown. */
export function shownFor(
  items: readonly OutlineHeading[],
  shown: readonly number[],
  index: number,
) {
  let found = -1;
  for (const at of shown) if (at <= index) found = at;
  if (found < 0) return -1;
  const section = items[found];
  const item = items[index];
  return section && item && item.pos < section.end ? found : -1;
}

/**
 * The shown headings to highlight for a search, as Word marks them: each
 * whose own text up to its first subheading has a match, or that stands
 * for a hidden heading with one.
 */
export function headingsWithMatches(
  items: readonly OutlineHeading[],
  shown: readonly number[],
  matches: readonly Pick<Match, 'from'>[],
): Set<number> {
  const marked = new Set<number>();
  for (const match of matches) {
    const index = shownFor(items, shown, headingAt(items, match.from + 1));
    if (index >= 0) marked.add(index);
  }
  return marked;
}
