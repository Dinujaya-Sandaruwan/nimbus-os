import { Fragment, type Node as PMNode } from 'prosemirror-model';
import { TextSelection, type Command, type EditorState } from 'prosemirror-state';

import { docAttrs } from '../../shared/model/document';
import { plainText } from '../../shared/model/schema';

export const SORT_DIALOG = 'sort';

export type SortType = 'text' | 'number' | 'date';

export interface SortKey {
  /** 0 sorts by the whole paragraph; otherwise the field or column, from 1. */
  field: number;
  type: SortType;
  descending: boolean;
}

export interface SortOptions {
  /** Sort by, then by, then by. */
  keys: SortKey[];
  /** The first item names the fields and keeps its place. */
  header: boolean;
  /** What splits a paragraph into fields: a tab, a comma or any character. */
  separator: string;
  caseSensitive: boolean;
}

/**
 * What Sort rearranges: paragraphs, or a table's rows. `from` and `to`
 * span the items, which are the nodes between them.
 */
export interface SortTarget {
  kind: 'paragraphs' | 'rows';
  from: number;
  to: number;
  items: PMNode[];
}

/** The table around the selection, with the depth it sits at. */
function tableAround(state: EditorState) {
  const { $from, $to } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name !== 'table') continue;
    const same = $to.depth >= depth && $to.before(depth) === $from.before(depth);
    return same ? { table: node, depth } : null;
  }
  return null;
}

/** A node's children from index `start` up to `end`, and the positions around them. */
function children(
  parent: PMNode,
  contentStart: number,
  start: number,
  end: number,
): Omit<SortTarget, 'kind'> {
  let from = contentStart;
  const items: PMNode[] = [];
  parent.forEach((child, offset, index) => {
    if (index === start) from = contentStart + offset;
    if (index >= start && index < end) items.push(child);
  });
  const to = from + items.reduce((size, item) => size + item.nodeSize, 0);
  return { from, to, items };
}

/**
 * What Sort works on. In a table it's the selected rows, or all of them
 * when the selection is in one row; rows that merge down can't be sorted.
 * Elsewhere it's the selected paragraphs, or every paragraph beside the
 * cursor when nothing is selected, as Word sorts the whole text.
 */
export function sortTarget(state: EditorState): SortTarget | null {
  const { $from, $to, empty } = state.selection;
  const around = tableAround(state);
  if (around) {
    const { table, depth } = around;
    const first = $from.index(depth);
    const last = $to.index(depth);
    const [start, end] = first === last ? [0, table.childCount] : [first, last + 1];
    const rows = children(table, $from.start(depth), start, end);
    const merged = rows.items.some((row) =>
      row.content.content.some((cell) => (cell.attrs.rowspan as number) > 1),
    );
    return merged ? null : { kind: 'rows', ...rows };
  }
  const range = $from.blockRange($to);
  if (!range) return null;
  // A selection dragged to the start of a paragraph leaves that one out.
  const short = $to.parentOffset === 0 && range.endIndex - range.startIndex > 1 ? 1 : 0;
  const [start, end] = empty
    ? [0, range.parent.childCount]
    : [range.startIndex, range.endIndex - short];
  const paragraphs = children(range.parent, range.$from.start(range.depth), start, end);
  return paragraphs.items.every((item) => item.isTextblock)
    ? { kind: 'paragraphs', ...paragraphs }
    : null;
}

/** An item's fields: a row's cells, or a paragraph split at the separator. */
export function itemFields(item: PMNode, separator: string): string[] {
  if (item.type.name === 'table_row') {
    return item.content.content.map((cell) => plainText(cell).trim());
  }
  return plainText(item).split(separator);
}

/**
 * Sort by's choices: Paragraphs and, when they split, each field; or a
 * table's columns. A header names them with its own text.
 */
export function sortFields(
  target: SortTarget,
  { header, separator }: Pick<SortOptions, 'header' | 'separator'>,
): { field: number; name: string }[] {
  const split = target.items.map((item) => itemFields(item, separator));
  const count = Math.max(0, ...split.map((texts) => texts.length));
  const rows = target.kind === 'rows';
  const names = Array.from({ length: count }, (_, index) => ({
    field: index + 1,
    name: (header && split[0]?.[index]?.trim()) || `${rows ? 'Column' : 'Field'} ${index + 1}`,
  }));
  if (rows) return names;
  return [{ field: 0, name: 'Paragraphs' }, ...(count > 1 ? names : [])];
}

/** Whether the target starts with a row Word marks to repeat as a header. */
export const startsWithHeader = (target: SortTarget): boolean =>
  target.kind === 'rows' && target.items[0]?.attrs.header === true;

/** What a key reads from an item: the whole paragraph for field 0. */
function keyText(item: PMNode, field: number, separator: string): string {
  if (field === 0) return plainText(item);
  return itemFields(item, separator)[field - 1] ?? '';
}

/** The first number in the text, with thousands separators; `1,250.5`, `-3`. */
export function textNumber(text: string): number | null {
  const match = /[-+]?\d[\d,]*(?:\.\d+)?|[-+]?\.\d+/.exec(text);
  return match ? Number(match[0].replaceAll(',', '')) : null;
}

/** The date the text is: `2026-09-28`, `9/28/2026`, `September 28, 2026`. */
export function textDate(text: string): number | null {
  const typed = text.trim();
  if (!/\d/.test(typed)) return null;
  const time = Date.parse(typed);
  return Number.isNaN(time) ? null : time;
}

/** Whether every text that isn't empty reads as the type. */
function allAre(texts: string[], type: Exclude<SortType, 'text'>): boolean {
  const filled = texts.map((text) => text.trim()).filter(Boolean);
  if (!filled.length) return false;
  if (type === 'date') return filled.every((text) => textDate(text) !== null);
  return filled.every((text) => /^[-+]?[\d,]*\.?\d+$/.test(text));
}

/** The type Word picks for a field: Number or Date when every entry is one. */
export function guessType(target: SortTarget, options: SortOptions, field: number): SortType {
  const items = options.header ? target.items.slice(1) : target.items;
  const texts = items.map((item) => keyText(item, field, options.separator));
  if (allAre(texts, 'number')) return 'number';
  if (allAre(texts, 'date')) return 'date';
  return 'text';
}

/**
 * Orders two items by one key. Empty text, and text with no number or
 * date to read, comes first, as Word puts it.
 */
function compareKey(a: string, b: string, { type }: SortKey, collator: Intl.Collator): number {
  if (type === 'text') return collator.compare(a.trim(), b.trim());
  const read = type === 'number' ? textNumber : textDate;
  const x = read(a) ?? -Infinity;
  const y = read(b) ?? -Infinity;
  return x === y ? 0 : x < y ? -1 : 1;
}

/** The items in their sorted order; the header, if any, stays first. */
export function sortItems(target: SortTarget, options: SortOptions, locale: string): PMNode[] {
  const head = options.header ? target.items.slice(0, 1) : [];
  const rest = target.items.slice(head.length);
  const collator = new Intl.Collator(locale, {
    sensitivity: options.caseSensitive ? 'variant' : 'accent',
    caseFirst: options.caseSensitive ? 'lower' : 'false',
    ignorePunctuation: false,
  });
  const keyed = rest.map((item) => ({
    item,
    texts: options.keys.map((key) => keyText(item, key.field, options.separator)),
  }));
  keyed.sort((a, b) => {
    for (const [index, key] of options.keys.entries()) {
      const order = compareKey(a.texts[index] ?? '', b.texts[index] ?? '', key, collator);
      if (order) return key.descending ? -order : order;
    }
    return 0;
  });
  return [...head, ...keyed.map(({ item }) => item)];
}

/** Sorts what `sortTarget` finds, selecting it after as Word does. */
export const sortText =
  (options: SortOptions): Command =>
  (state, dispatch) => {
    const target = sortTarget(state);
    if (!target || !options.keys.length) return false;
    if (dispatch) {
      const locale = docAttrs(state.doc).settings.lang || 'en-US';
      const sorted = sortItems(target, options, locale);
      const tr = state.tr.replaceWith(target.from, target.to, Fragment.fromArray(sorted));
      const selection =
        target.kind === 'rows'
          ? TextSelection.near(tr.doc.resolve(target.from + 1))
          : TextSelection.between(tr.doc.resolve(target.from + 1), tr.doc.resolve(target.to - 1));
      dispatch(tr.setSelection(selection).scrollIntoView());
    }
    return true;
  };
