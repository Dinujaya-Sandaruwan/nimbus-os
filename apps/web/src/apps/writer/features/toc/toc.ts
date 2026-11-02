import type { Node as PMNode } from 'prosemirror-model';
import {
  Selection,
  TextSelection,
  type Command,
  type EditorState,
  type Transaction,
} from 'prosemirror-state';

import { bookmarks, markHeading } from '../../shared/editor/bookmarks';
import { pageAt } from '../../shared/editor/pages';
import { docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';
import { headingLevel } from '../../shared/model/resolve';
import { schema } from '../../shared/model/schema';
import type { ParaProps, TabLeader } from '../../shared/model/types';

/** The Table of Contents dialog's name in the store. */
export const TOC_DIALOG = 'toc';
/** The Update Table of Contents dialog's name in the store. */
export const UPDATE_TOC_DIALOG = 'update-toc';

/** What a table of contents shows, as the Table of Contents dialog sets it. */
export interface TocOptions {
  /** Show levels: headings 1 to this. */
  levels: number;
  /** Use hyperlinks instead of page numbers: each entry goes to its heading. */
  links: boolean;
  pageNumbers: boolean;
  /** Right align page numbers, at a tab stop at the margin. */
  rightAlign: boolean;
  leader: TabLeader;
}

export const DEFAULT_TOC: TocOptions = {
  levels: 3,
  links: true,
  pageNumbers: true,
  rightAlign: true,
  leader: 'dot',
};

export const MAX_TOC_LEVELS = 9;

/** The field code Word writes for a table of contents with these options. */
export function tocInstr(options: TocOptions): string {
  return [
    'TOC',
    `\\o "1-${options.levels}"`,
    options.links && '\\h',
    '\\z',
    '\\u',
    !options.pageNumbers && '\\n',
    options.pageNumbers && !options.rightAlign && '\\p " "',
  ]
    .filter(Boolean)
    .join(' ');
}

/** A table of contents' options, read back from its field code and its first entry's tab. */
export function tocOptions(toc: PMNode): TocOptions {
  const instr = String(toc.attrs.instr);
  const levels = /\\o\s+"1-(\d)"/.exec(instr)?.[1];
  let leader: TabLeader = DEFAULT_TOC.leader;
  toc.forEach((entry) => {
    const tabs = (entry.attrs.props as ParaProps).tabs;
    if (entry.attrs.style !== 'TOCHeading' && tabs?.[0]) leader = tabs[0].leader;
  });
  return {
    levels: levels ? Number(levels) : Number(toc.attrs.levels) || DEFAULT_TOC.levels,
    links: /\\h\b/.test(instr),
    pageNumbers: !/\\n\b/.test(instr),
    rightAlign: !/\\p\b/.test(instr),
    leader,
  };
}

/** A table of contents typed by hand has no field to update. */
export const isManual = (toc: PMNode) => !String(toc.attrs.instr).trim();

/** A heading a table of contents lists, by the position before its paragraph. */
export interface TocHeading {
  pos: number;
  level: number;
  text: string;
}

/**
 * The headings a table of contents lists, in order: those with text at
 * outline levels 1 to `levels`, leaving out any in a table of contents
 * or a text box, as Word does.
 */
export function tocHeadings(doc: PMNode, levels: number): TocHeading[] {
  const { styles } = docAttrs(doc);
  const found: TocHeading[] = [];
  doc.descendants((node, pos) => {
    if (node.type === schema.nodes.toc || node.type === schema.nodes.text_box) return false;
    if (!node.isTextblock) return true;
    const attrs = node.attrs as { style: string; props: ParaProps };
    const level = headingLevel(styles, attrs.style, attrs.props);
    const text = node.textContent.replace(/\s+/g, ' ').trim();
    if (level && level <= levels && text) found.push({ pos, level, text });
    return false;
  });
  return found;
}

/** The tables of contents in a document, by the position before each. */
export function tocsIn(doc: PMNode): { node: PMNode; pos: number }[] {
  const found: { node: PMNode; pos: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.type === schema.nodes.toc) found.push({ node, pos });
    return node.type !== schema.nodes.toc && !node.isTextblock;
  });
  return found;
}

/** The table of contents holding the selection, else the document's first. */
export function currentToc(state: EditorState): { node: PMNode; pos: number } | null {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--)
    if ($from.node(depth).type === schema.nodes.toc)
      return { node: $from.node(depth), pos: $from.before(depth) };
  return tocsIn(state.doc)[0] ?? null;
}

/** One entry: the heading's text, then its page number at a tab stop or after a space. */
function entryParagraph(
  heading: TocHeading,
  page: number,
  anchor: string | null,
  options: TocOptions,
  width: number,
): PMNode {
  const marks = anchor ? [schema.marks.link.create({ anchor })] : [];
  const content: PMNode[] = [schema.text(heading.text, marks)];
  const tabbed = options.pageNumbers && options.rightAlign;
  if (options.pageNumbers) {
    content.push(tabbed ? schema.nodes.tab.create(null, null, marks) : schema.text(' ', marks));
    content.push(schema.text(String(page), marks));
  }
  const props: ParaProps = tabbed
    ? { tabs: [{ pos: width, align: 'right', leader: options.leader }] }
    : {};
  return schema.nodes.paragraph.create({ style: `TOC${heading.level}`, props }, content);
}

/** What Word puts in a table of contents with no headings to list. */
export const NO_ENTRIES = 'No table of contents entries found.';

/**
 * A table of contents' paragraphs worked out afresh from the document's
 * headings, bookmarking each as `_Toc` when its entries link. `tr` holds
 * the bookmarks; `state` is before them, for the headings' pages.
 */
function entries(state: EditorState, tr: Transaction, options: TocOptions): PMNode[] {
  const width = textWidth(docAttrs(state.doc).page);
  const found = tocHeadings(state.doc, options.levels);
  if (!found.length)
    return [schema.nodes.paragraph.create({ style: 'Normal' }, schema.text(NO_ENTRIES))];
  return found.map((heading) => {
    const anchor = options.links ? markHeading(tr, tr.mapping.map(heading.pos), '_Toc') : null;
    return entryParagraph(heading, pageAt(state, heading.pos + 1), anchor, options, width);
  });
}

/** Word's built-in tables: two that update, titled differently, and one typed by hand. */
export interface TocPreset {
  name: string;
  title: string;
  manual?: boolean;
}

export const TOC_PRESETS: readonly TocPreset[] = [
  { name: 'Automatic Table 1', title: 'Contents' },
  { name: 'Automatic Table 2', title: 'Table of Contents' },
  { name: 'Manual Table', title: 'Table of Contents', manual: true },
];

/** The entries a manual table starts with, for the reader to type over. */
function manualEntries(state: EditorState): PMNode[] {
  const options = { ...DEFAULT_TOC, links: false };
  const width = textWidth(docAttrs(state.doc).page);
  return [1, 2, 3, 1].map((level, index) =>
    entryParagraph(
      { pos: 0, level, text: `Type chapter title (level ${level})` },
      index + 1,
      null,
      options,
      width,
    ),
  );
}

/**
 * Where a block goes at the cursor, as Word puts one: before the
 * paragraph when the cursor starts it, after it when the cursor ends it,
 * and between its halves otherwise. Null where no block can go.
 */
function blockPlace(tr: Transaction): number | null {
  const $from = Selection.findFrom(tr.selection.$from, 1, true)?.$from;
  if (!$from?.parent.isTextblock) return null;
  const container = $from.node($from.depth - 1);
  const index = $from.index($from.depth - 1);
  if (!container.canReplaceWith(index, index, schema.nodes.toc)) return null;
  if ($from.parentOffset === 0) return $from.before();
  if ($from.parentOffset === $from.parent.content.size) return $from.after();
  tr.split($from.pos);
  return tr.doc.resolve(tr.mapping.map($from.pos)).before();
}

/**
 * Puts in a table of contents from Word's gallery or the Table of
 * Contents dialog. It takes the place of the one there is, as Word's
 * does, else goes at the cursor; the cursor lands after it.
 */
export function insertToc(preset: TocPreset | null, options: TocOptions = DEFAULT_TOC): Command {
  return (state, dispatch) => {
    const existing = currentToc(state);
    const tr = state.tr;
    let at: number | null;
    let title: PMNode[] = [];
    if (existing) {
      at = existing.pos;
      existing.node.forEach((child) => {
        if (child.attrs.style === 'TOCHeading') title.push(child);
      });
    } else {
      if (!state.selection.empty) tr.deleteSelection();
      at = blockPlace(tr);
    }
    if (at === null) return false;
    if (!dispatch) return true;
    // `at` is where the steps so far leave things; the bookmarks come after.
    const placed = tr.steps.length;
    if (preset)
      title = [schema.nodes.paragraph.create({ style: 'TOCHeading' }, schema.text(preset.title))];
    const toc = schema.nodes.toc.create(
      {
        levels: options.levels,
        links: options.links,
        instr: preset?.manual ? '' : tocInstr(options),
      },
      [...title, ...(preset?.manual ? manualEntries(state) : entries(state, tr, options))],
    );
    const map = tr.mapping.slice(placed);
    const start = map.map(at);
    if (existing) tr.replaceWith(start, map.map(existing.pos + existing.node.nodeSize), toc);
    else tr.insert(start, toc);
    const after = start + toc.nodeSize;
    if (tr.doc.resolve(after).nodeAfter?.type !== schema.nodes.paragraph)
      tr.insert(after, schema.nodes.paragraph.create({ style: 'Normal' }));
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
    dispatch(tr.scrollIntoView());
    return true;
  };
}

/** The page number an entry shows: the text after its last tab, or after its last space. */
function pageRange(entry: PMNode, pos: number): { from: number; to: number } | null {
  let from = -1;
  entry.forEach((child, offset) => {
    if (child.type === schema.nodes.tab) from = offset + 1;
    else if (child.isText && from < 0) {
      const space = (child.text ?? '').lastIndexOf(' ');
      if (space >= 0 && /^\d+$/.test((child.text ?? '').slice(space + 1)))
        from = offset + space + 1;
    }
  });
  return from < 0 ? null : { from: pos + 1 + from, to: pos + 1 + entry.content.size };
}

/** The heading an entry goes to: its link's bookmark, else the heading in the same place in the list. */
function entryHeading(
  entry: PMNode,
  index: number,
  names: Map<string, number>,
  headings: readonly TocHeading[],
): number | null {
  const link = entry.content.content
    .flatMap((child) => child.marks)
    .find((mark) => mark.type === schema.marks.link && mark.attrs.anchor);
  const bookmark = link ? names.get(String(link.attrs.anchor)) : undefined;
  return bookmark ?? headings[index]?.pos ?? null;
}

/**
 * Update Table: the tables of contents worked out again, all of each or
 * only its page numbers, keeping entries edited by hand. Manual tables
 * are left be. False when there's nothing to update.
 */
export function updateToc(pagesOnly: boolean): Command {
  return (state, dispatch) => {
    const tocs = tocsIn(state.doc).filter(({ node }) => !isManual(node));
    if (!tocs.length) return false;
    if (!dispatch) return true;
    const tr = state.tr;
    const names = bookmarks(state.doc);
    for (const { node, pos } of tocs) {
      const options = tocOptions(node);
      if (pagesOnly) {
        const headings = tocHeadings(state.doc, options.levels);
        let index = 0;
        node.forEach((entry, offset) => {
          if (entry.attrs.style === 'TOCHeading') return;
          const at = pos + 1 + offset;
          const range = pageRange(entry, at);
          const heading = entryHeading(entry, index++, names, headings);
          if (!range || heading === null) return;
          const page = String(pageAt(state, heading + 1));
          if (state.doc.textBetween(range.from, range.to) === page) return;
          const marks = state.doc.resolve(range.from + 1).marks();
          tr.replaceWith(
            tr.mapping.map(range.from),
            tr.mapping.map(range.to),
            schema.text(page, marks),
          );
        });
        continue;
      }
      const title: PMNode[] = [];
      node.forEach((child) => {
        if (child.attrs.style === 'TOCHeading') title.push(child);
      });
      const fresh = schema.nodes.toc.create(node.attrs, [...title, ...entries(state, tr, options)]);
      tr.replaceWith(tr.mapping.map(pos), tr.mapping.map(pos + node.nodeSize), fresh);
    }
    if (!tr.docChanged) return true;
    dispatch(tr);
    return true;
  };
}

/** Remove Table of Contents: takes out the one holding the cursor, else the first. */
export const removeToc: Command = (state, dispatch) => {
  const toc = currentToc(state);
  if (!toc) return false;
  if (!dispatch) return true;
  const tr = state.tr.delete(toc.pos, toc.pos + toc.node.nodeSize);
  if (!tr.doc.childCount) tr.insert(0, schema.nodes.paragraph.create({ style: 'Normal' }));
  const $at = tr.doc.resolve(Math.min(toc.pos, tr.doc.content.size));
  dispatch(tr.setSelection(Selection.near($at)).scrollIntoView());
  return true;
};
