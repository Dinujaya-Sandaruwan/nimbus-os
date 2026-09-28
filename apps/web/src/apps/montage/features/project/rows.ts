/** The rows the Project panel shows and how clicking selects among them. */
import type { Id, Project, ProjectItem } from '../../shared/model/types';
import { sortItems, visibleItems, type SortOrder } from './columns';

export interface Row {
  item: ProjectItem;
  /** How many bins deep it sits below the open bin, for indenting. */
  depth: number;
}

/**
 * The open bin's items, sorted, with the contents of expanded bins
 * beneath them. While searching, matches are listed flat.
 */
export function listRows(
  project: Project,
  binId: Id | null,
  query: string,
  sort: SortOrder,
  expanded: ReadonlySet<Id>,
): Row[] {
  if (query.trim()) {
    return sortItems(project, visibleItems(project, binId, query), sort).map((item) => ({
      item,
      depth: 0,
    }));
  }
  const rows: Row[] = [];
  const add = (bin: Id | null, depth: number) => {
    for (const item of sortItems(project, visibleItems(project, bin, ''), sort)) {
      rows.push({ item, depth });
      if (item.kind === 'bin' && expanded.has(item.id)) add(item.id, depth + 1);
    }
  };
  add(binId, 0);
  return rows;
}

export interface Selection {
  selected: Id[];
  /** Where a Shift-click range starts. */
  anchor: Id | null;
  /** The item last clicked or stepped to, which arrow keys move on from. */
  lead: Id | null;
}

export interface ClickModifiers {
  /** Ctrl or ⌘: add or remove one item. */
  toggle: boolean;
  /** Shift: select from the anchor to here. */
  range: boolean;
}

/** The selection after clicking `id` among items listed in `order`. */
export function clickSelect(
  current: Selection,
  order: readonly Id[],
  id: Id,
  { toggle, range }: ClickModifiers,
): Selection {
  if (range && current.anchor !== null) {
    const from = order.indexOf(current.anchor);
    const to = order.indexOf(id);
    if (from >= 0 && to >= 0) {
      const span = order.slice(Math.min(from, to), Math.max(from, to) + 1);
      const selected = toggle ? [...new Set([...current.selected, ...span])] : span;
      return { selected, anchor: current.anchor, lead: id };
    }
  }
  if (toggle) {
    const selected = current.selected.includes(id)
      ? current.selected.filter((s) => s !== id)
      : [...current.selected, id];
    return { selected, anchor: id, lead: id };
  }
  return { selected: [id], anchor: id, lead: id };
}

/** The selection after an arrow key moves it by `step` rows (Shift extends it). */
export function stepSelect(
  current: Selection,
  order: readonly Id[],
  step: number,
  extend: boolean,
): Selection {
  if (!order.length) return current;
  const last = current.lead ?? current.selected.at(-1);
  const index = last === undefined ? -1 : order.indexOf(last);
  let target = index + step;
  if (index < 0) target = step > 0 ? 0 : order.length - 1;
  const next = order[Math.max(0, Math.min(order.length - 1, target))];
  if (next === undefined) return current;
  if (!extend) return { selected: [next], anchor: next, lead: next };
  const anchor = current.anchor ?? next;
  return clickSelect({ ...current, anchor }, order, next, {
    toggle: false,
    range: true,
  });
}
