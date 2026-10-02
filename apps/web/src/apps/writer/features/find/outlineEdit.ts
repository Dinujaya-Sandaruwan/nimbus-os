import { TextSelection, type Command } from 'prosemirror-state';

import { schema } from '../../shared/model/schema';
import type { ParaProps } from '../../shared/model/types';

import type { OutlineHeading } from './headings';

/** Where a heading's own text ends: at its first subheading, or its section's end. */
const ownEnd = (items: readonly OutlineHeading[], index: number): number => {
  const item = items[index];
  const next = items[index + 1];
  if (!item) return 0;
  return next && next.pos < item.end ? next.pos : item.end;
};

/** The heading at `index` and those under it, which move a level together. */
const withSubheadings = (items: readonly OutlineHeading[], index: number): OutlineHeading[] => {
  const item = items[index];
  return item ? items.filter((other) => other.pos >= item.pos && other.pos < item.end) : [];
};

/**
 * Promote (-1) and Demote (+1): moves a heading and its subheadings a
 * level up or down, as the pane's menu does; none can pass Heading 1 or 9.
 */
export function shiftHeading(items: readonly OutlineHeading[], index: number, by: number): Command {
  return (state, dispatch) => {
    const moved = withSubheadings(items, index);
    if (!moved.length || moved.some(({ level }) => level + by < 1 || level + by > 9)) return false;
    if (!dispatch) return true;
    const tr = state.tr;
    for (const { pos, level } of moved) {
      const node = tr.doc.nodeAt(pos);
      if (!node) continue;
      const { outlineLevel: _dropped, ...props } = (node.attrs.props ?? {}) as ParaProps;
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, style: `Heading${level + by}`, props });
    }
    dispatch(tr);
    return true;
  };
}

export type NewHeading = 'before' | 'after' | 'sub';

/**
 * New Heading Before and After, and New Subheading: an empty heading
 * before this one, after its section, or after its own text a level
 * down, with the cursor in it.
 */
export function newHeading(
  items: readonly OutlineHeading[],
  index: number,
  where: NewHeading,
): Command {
  return (state, dispatch) => {
    const item = items[index];
    if (!item || (where === 'sub' && item.level >= 9)) return false;
    if (!dispatch) return true;
    const level = where === 'sub' ? item.level + 1 : item.level;
    const pos = where === 'before' ? item.pos : where === 'after' ? item.end : ownEnd(items, index);
    const tr = state.tr.insert(pos, schema.nodes.paragraph.create({ style: `Heading${level}` }));
    dispatch(tr.setSelection(TextSelection.create(tr.doc, pos + 1)).scrollIntoView());
    return true;
  };
}

/** Select Heading and Content: the heading and all its section holds. */
export function selectSection(item: OutlineHeading): Command {
  return (state, dispatch) => {
    const { doc } = state;
    dispatch?.(
      state.tr
        .setSelection(TextSelection.between(doc.resolve(item.pos), doc.resolve(item.end), 1))
        .scrollIntoView(),
    );
    return true;
  };
}

/** Delete: takes the heading away with all its section holds. */
export function deleteSection(item: OutlineHeading): Command {
  return (state, dispatch) => {
    dispatch?.(state.tr.delete(item.pos, item.end).scrollIntoView());
    return true;
  };
}
