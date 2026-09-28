import type { Mark, Node as PMNode } from 'prosemirror-model';
import { Selection, TextSelection, type Command, type EditorState } from 'prosemirror-state';

import { docAttrs } from '../../shared/model/document';
import { headingLevel } from '../../shared/model/resolve';
import { schema } from '../../shared/model/schema';
import type { ParaProps } from '../../shared/model/types';

/** The Insert Hyperlink dialog's name in the store. */
export const LINK_DIALOG = 'link';

/** The anchor Word gives the top of the document. */
export const TOP_ANCHOR = '_top';

/** The character styles Word gives link text, before and after it's followed. */
const LINK_STYLES = new Set(['Hyperlink', 'FollowedHyperlink']);

export interface LinkTarget {
  /** A web or e-mail address or a file's path; empty for a place in the document. */
  href: string;
  /** A bookmark in this document, or `_top`. */
  anchor: string | null;
  /** The ScreenTip. */
  title: string | null;
}

/** A link's whole run of text, as Word selects it to edit. */
export interface LinkRun extends LinkTarget {
  from: number;
  to: number;
  text: string;
}

const linkOf = (node: PMNode | null | undefined): Mark | undefined =>
  node ? schema.marks.link.isInSet(node.marks) : undefined;

function runAround(doc: PMNode, from: number, to: number, mark: Mark): LinkRun | null {
  const $from = doc.resolve(from);
  const parent = $from.parent;
  let begin = -1;
  let at = $from.start();
  for (let index = 0; index <= parent.childCount; index++) {
    const child = index < parent.childCount ? parent.child(index) : null;
    if (child && linkOf(child)?.eq(mark)) {
      if (begin < 0) begin = at;
    } else if (begin >= 0) {
      if (begin <= from && at >= to) {
        const attrs = mark.attrs as LinkTarget;
        return {
          from: begin,
          to: at,
          text: doc.textBetween(begin, at, '', ''),
          href: attrs.href,
          anchor: attrs.anchor,
          title: attrs.title,
        };
      }
      begin = -1;
    }
    at += child?.nodeSize ?? 0;
  }
  return null;
}

/** The link at `pos`, from the text after it or else before it. */
export function linkRunAt(doc: PMNode, pos: number): LinkRun | null {
  const $pos = doc.resolve(pos);
  if (!$pos.parent.inlineContent) return null;
  const mark = linkOf($pos.nodeAfter) ?? linkOf($pos.nodeBefore);
  return mark ? runAround(doc, pos, pos, mark) : null;
}

/** The link the cursor is in, or that holds the whole selection. */
export function linkAt(state: EditorState): LinkRun | null {
  const { $from, $to, empty, from, to } = state.selection;
  if (empty) return linkRunAt(state.doc, from);
  if (!$from.sameParent($to) || !$from.parent.inlineContent) return null;
  const mark = linkOf($from.nodeAfter);
  return mark ? runAround(state.doc, from, to, mark) : null;
}

const SCHEME = /^[a-z][a-z\d+.-]*:/i;
const EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/;
const DOMAIN = /^(www\.|[\w-]+(\.[\w-]+)*\.[a-z]{2,}([/:?#]|$))/i;

/**
 * What Word makes of a typed address: an e-mail address gains `mailto:`,
 * a web address without a scheme `http://`; paths stay as they are.
 */
export function normalizeAddress(text: string): string {
  const address = text.trim();
  if (!address || address.startsWith('/') || SCHEME.test(address)) return address;
  if (EMAIL.test(address)) return `mailto:${address}`;
  if (DOMAIN.test(address)) return `http://${address}`;
  return address;
}

/** An e-mail link's address, with the subject Word puts after it. */
export function mailto(address: string, subject: string): string {
  const to = address.trim().replace(/^mailto:/i, '');
  return `mailto:${to}${subject.trim() ? `?subject=${encodeURIComponent(subject.trim())}` : ''}`;
}

/** The address and subject of a `mailto:` link. */
export function parseMailto(href: string): { address: string; subject: string } {
  const [address = '', query = ''] = href.replace(/^mailto:/i, '').split('?');
  const subject = new URLSearchParams(query).get('subject') ?? '';
  return { address: decodeURIComponent(address), subject };
}

/** The bookmarks in a document, by name, with where each sits. */
export function bookmarks(doc: PMNode): Map<string, number> {
  const found = new Map<string, number>();
  doc.descendants((node, pos) => {
    if (node.type === schema.nodes.bookmark) found.set(String(node.attrs.name), pos);
    return !node.isTextblock || node.childCount > 0;
  });
  return found;
}

/** Where a link to `anchor` goes: the top of the document or its bookmark. */
export function anchorPosition(doc: PMNode, anchor: string): number | null {
  if (anchor === TOP_ANCHOR) return Selection.atStart(doc).from;
  return bookmarks(doc).get(anchor) ?? null;
}

/** A heading Place in This Document lists, by the position before it. */
export interface HeadingPlace {
  pos: number;
  level: number;
  text: string;
}

/**
 * The places Place in This Document offers: the headings in order, and
 * the bookmarks by name, less the hidden ones Word names with `_`.
 */
export function places(doc: PMNode): { headings: HeadingPlace[]; bookmarks: string[] } {
  const { styles } = docAttrs(doc);
  const headings: HeadingPlace[] = [];
  doc.forEach((node, pos) => {
    if (node.type !== schema.nodes.paragraph) return;
    const attrs = node.attrs as { style: string; props: ParaProps };
    const level = headingLevel(styles, attrs.style, attrs.props);
    const text = node.textContent.trim();
    if (level && text) headings.push({ pos, level, text });
  });
  const names = [...bookmarks(doc).keys()].filter((name) => !name.startsWith('_'));
  return { headings, bookmarks: names.sort((a, b) => a.localeCompare(b)) };
}

/** A hidden bookmark name for a heading, as Word adds one for a link to it. */
function headingBookmark(taken: Map<string, number>): string {
  for (;;) {
    const name = `_Toc${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;
    if (!taken.has(name)) return name;
  }
}

export interface LinkInput extends LinkTarget {
  /** The text to display; null keeps the selected text as it is. */
  text: string | null;
  /** A heading to link to, by the position before it, bookmarked if it isn't yet. */
  heading?: number;
}

/**
 * Insert ▸ Link: links the selection, or the link being edited, to a
 * target. Text to display that differs from the text replaces it; with
 * nothing selected the text (or the address) is typed in. The text takes
 * the Hyperlink style and the cursor ends up after it.
 */
export function setLink(input: LinkInput): Command {
  return (state, dispatch) => {
    const existing = linkAt(state);
    const { from, to } = existing ?? state.selection;
    const shown = input.text ?? '';
    const typed = from === to ? ([shown, input.href, input.anchor].find(Boolean) ?? '') : shown;
    if (from === to && !typed) return false;
    if (!state.selection.$from.parent.inlineContent && !existing) return false;
    if (!dispatch) return true;

    const tr = state.tr;
    let anchor = input.anchor;
    if (input.heading !== undefined) {
      const heading = state.doc.nodeAt(input.heading);
      if (!heading?.isTextblock) return false;
      const first = heading.firstChild;
      if (first?.type === schema.nodes.bookmark) anchor = String(first.attrs.name);
      else {
        anchor = headingBookmark(bookmarks(state.doc));
        tr.insert(input.heading + 1, schema.nodes.bookmark.create({ name: anchor }));
      }
    }
    const start = tr.mapping.map(from);
    const end = tr.mapping.map(to, -1);
    const link = schema.marks.link.create({
      href: anchor ? '' : input.href,
      anchor,
      title: input.title === '' ? null : input.title,
    });
    const style = schema.marks.char_style.create({ id: 'Hyperlink' });
    const current = state.doc.textBetween(from, to, '', '');

    let after: number;
    if (typed && typed !== current) {
      const $start = tr.doc.resolve(start);
      const around =
        start === end ? (state.storedMarks ?? $start.marks()) : ($start.nodeAfter?.marks ?? []);
      const marks = style.addToSet(link.addToSet(around));
      tr.replaceWith(start, end, schema.text(typed, marks));
      after = start + typed.length;
    } else {
      tr.removeMark(start, end, schema.marks.link);
      tr.addMark(start, end, link).addMark(start, end, style);
      after = end;
    }
    tr.setSelection(TextSelection.create(tr.doc, after));
    // Typing on after a link carries on in plain text.
    tr.setStoredMarks(
      tr.doc
        .resolve(after)
        .marks()
        .filter((mark) => mark.type !== schema.marks.link && !isLinkStyle(mark)),
    );
    dispatch(tr.scrollIntoView());
    return true;
  };
}

const isLinkStyle = (mark: Mark) =>
  mark.type === schema.marks.char_style && LINK_STYLES.has(String(mark.attrs.id));

/** Remove Link: the link at the cursor, or every link in the selection, back to plain text. */
export const removeLink: Command = (state, dispatch) => {
  const existing = linkAt(state);
  const { from, to } = existing ?? state.selection;
  if (!state.doc.rangeHasMark(from, to, schema.marks.link)) return false;
  if (!dispatch) return true;
  const tr = state.tr;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || !linkOf(node)) return;
    const start = Math.max(from, pos);
    const end = Math.min(to, pos + node.nodeSize);
    tr.removeMark(start, end, schema.marks.link);
    for (const mark of node.marks) if (isLinkStyle(mark)) tr.removeMark(start, end, mark);
  });
  dispatch(tr);
  return true;
};

/** Where following a link goes. */
export type LinkDestination =
  | { kind: 'web'; url: string }
  | { kind: 'mail'; href: string }
  | { kind: 'file'; path: string }
  | { kind: 'place'; pos: number }
  | { kind: 'missing' };

export function destination(doc: PMNode, link: LinkTarget): LinkDestination {
  if (link.anchor) {
    const pos = anchorPosition(doc, link.anchor);
    return pos === null ? { kind: 'missing' } : { kind: 'place', pos };
  }
  if (/^https?:/i.test(link.href)) return { kind: 'web', url: link.href };
  if (/^mailto:/i.test(link.href)) return { kind: 'mail', href: link.href };
  if (link.href.startsWith('/')) return { kind: 'file', path: link.href };
  return { kind: 'missing' };
}

/**
 * Colours a followed link as Word does, with FollowedHyperlink in place of
 * Hyperlink. It isn't an edit, so it stays out of undo.
 */
export function markFollowed(run: Pick<LinkRun, 'from' | 'to'>): Command {
  return (state, dispatch) => {
    const followed = schema.marks.char_style.create({ id: 'FollowedHyperlink' });
    const tr = state.tr;
    state.doc.nodesBetween(run.from, run.to, (node, pos) => {
      const style = node.marks.find(isLinkStyle);
      if (node.isText && style?.attrs.id === 'Hyperlink')
        tr.addMark(Math.max(run.from, pos), Math.min(run.to, pos + node.nodeSize), followed);
    });
    if (!tr.docChanged) return false;
    dispatch?.(tr.setMeta('addToHistory', false));
    return true;
  };
}
