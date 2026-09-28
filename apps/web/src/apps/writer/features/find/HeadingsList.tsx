import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { useWriter } from '../../shared/editor/store';

import { goToTarget } from './goTo';
import {
  hasSubheadings,
  headingAt,
  headingsWithMatches,
  outline,
  shownFor,
  shownHeadings,
  type OutlineHeading,
} from './headings';
import { searchOf } from './highlight';
import styles from './NavigationPane.module.css';
import {
  deleteSection,
  newHeading,
  selectSection,
  shiftHeading,
  type NewHeading,
} from './outlineEdit';

/** What Word's pane says when the document has no headings to list. */
const NO_HEADINGS =
  "Create an interactive outline of your document. It's a great way to keep track of where you are or quickly move your content around. To get started, go to the Home tab and apply Heading styles to the headings in your document.";

/**
 * The Navigation pane's Headings tab: the document's outline, each
 * heading going to its place when clicked, its subheadings folded away
 * with the triangle beside it. The heading the cursor is under is
 * selected, and those over search results are marked.
 */
export function HeadingsList() {
  const editor = useWriter((state) => state.editor);
  const run = useWriter((state) => state.run);
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(new Set());
  const [maxLevel, setMaxLevel] = useState(9);
  const items = outline(editor.doc);
  if (!items.length) return <p className={styles.hint}>{NO_HEADINGS}</p>;

  const shown = shownHeadings(items, collapsed, maxLevel);
  const current = shownFor(items, shown, headingAt(items, editor.selection.head));
  const { query, matches } = searchOf(editor);
  const marked = query ? headingsWithMatches(items, shown, matches) : new Set<number>();

  const toggle = (index: number) =>
    setCollapsed((was) => {
      const next = new Set(was);
      if (!next.delete(index)) next.add(index);
      return next;
    });

  // Headings are folded by where they stand, which adding or taking one away changes.
  const add = (index: number, where: NewHeading) => {
    setCollapsed(new Set());
    run(newHeading(items, index, where));
  };

  const menu = (index: number, item: OutlineHeading): MenuEntry[] => [
    {
      label: 'Promote',
      disabled: !shiftHeading(items, index, -1)(editor),
      onSelect: () => run(shiftHeading(items, index, -1), false),
    },
    {
      label: 'Demote',
      disabled: !shiftHeading(items, index, 1)(editor),
      onSelect: () => run(shiftHeading(items, index, 1), false),
    },
    { type: 'separator' },
    { label: 'New Heading Before', onSelect: () => add(index, 'before') },
    { label: 'New Heading After', onSelect: () => add(index, 'after') },
    { label: 'New Subheading', disabled: item.level >= 9, onSelect: () => add(index, 'sub') },
    { type: 'separator' },
    {
      label: 'Delete',
      onSelect: () => {
        setCollapsed(new Set());
        run(deleteSection(item), false);
      },
    },
    { label: 'Select Heading and Content', onSelect: () => run(selectSection(item)) },
    { type: 'separator' },
    { label: 'Expand All', onSelect: () => setCollapsed(new Set()) },
    {
      label: 'Collapse All',
      onSelect: () =>
        setCollapsed(new Set(items.flatMap((_, at) => (hasSubheadings(items, at) ? [at] : [])))),
    },
    {
      label: 'Show Heading Levels',
      submenu: [
        ...Array.from({ length: 9 }, (_, at) => ({
          label: `Show Heading ${at + 1}`,
          checked: at < 8 && maxLevel === at + 1,
          onSelect: () => setMaxLevel(at + 1),
        })),
        { label: 'All', checked: maxLevel === 9, onSelect: () => setMaxLevel(9) },
      ],
    },
  ];

  return (
    <ul className={styles.headings} aria-label="Headings">
      {shown.map((index) => {
        const item = items[index];
        if (!item) return null;
        const folds = hasSubheadings(items, index);
        const open = !collapsed.has(index);
        return (
          <li key={index} className={styles.heading} style={{ paddingLeft: (item.level - 1) * 14 }}>
            {folds ? (
              <button
                type="button"
                className={styles.fold}
                aria-label={open ? `Collapse ${item.text}` : `Expand ${item.text}`}
                aria-expanded={open}
                onClick={() => toggle(index)}
              >
                {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              </button>
            ) : (
              <span className={styles.fold} />
            )}
            <button
              type="button"
              className={styles.result}
              aria-current={index === current || undefined}
              data-match={marked.has(index) || undefined}
              data-level={item.level}
              title={item.text}
              onClick={() => run(goToTarget({ pos: item.pos }), false)}
              onContextMenu={(event) => openContextMenu(event, menu(index, item))}
            >
              {item.text}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
