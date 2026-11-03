import { ArrowDownUp, ChevronRight, ChevronsDownUp, ChevronsUpDown, Hash } from 'lucide-react';

import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import type { TagNode } from '../../shared/links';
import { Spinner } from '../../shared/ui';

import { sortedTags, type TagSort } from './model';
import styles from './TagsPanel.module.css';

const SORTS: { sort: TagSort; label: string }[] = [
  { sort: 'name-asc', label: 'Tag Name (A to Z)' },
  { sort: 'name-desc', label: 'Tag Name (Z to A)' },
  { sort: 'count-desc', label: 'Frequency (High to Low)' },
  { sort: 'count-asc', label: 'Frequency (Low to High)' },
];

interface TagsPanelProps {
  tree: readonly TagNode[];
  /** Still reading notes, so more tags may turn up and counts may rise. */
  reading: boolean;
  onSearch: (tag: string) => void;
  /** Tags showing those below them, which are remembered like the file tree's folders. */
  open: ReadonlySet<string>;
  onOpenChange: (open: ReadonlySet<string>) => void;
  sort: TagSort;
  onSort: (sort: TagSort) => void;
}

function parents(nodes: readonly TagNode[]): string[] {
  return nodes.flatMap((node) =>
    node.children.length ? [node.tag, ...parents(node.children)] : [],
  );
}

/** Every tag in the vault, nested by its slashes, each with how many notes have it. */
export function TagsPanel({
  tree,
  reading,
  onSearch,
  open,
  onOpenChange,
  sort,
  onSort,
}: TagsPanelProps) {
  const toggle = (tag: string) => {
    const next = new Set(open);
    if (!next.delete(tag)) next.add(tag);
    onOpenChange(next);
  };
  const row = { open, sort, onToggle: toggle, onSearch };
  const anyOpen = open.size > 0;
  const allLabel = anyOpen ? 'Collapse all' : 'Expand all';
  const nested = parents(tree);

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar} role="toolbar" aria-label="Tags">
        <button
          type="button"
          className={styles.tool}
          aria-label="Sort order"
          title="Sort order"
          onClick={(event) => {
            const entries: MenuEntry[] = SORTS.map((option) => ({
              label: option.label,
              checked: option.sort === sort,
              onSelect: () => onSort(option.sort),
            }));
            entries.splice(2, 0, { type: 'separator' });
            openContextMenu(event, entries);
          }}
        >
          <ArrowDownUp size={15} />
        </button>
        <button
          type="button"
          className={styles.tool}
          aria-label={allLabel}
          title={allLabel}
          disabled={!anyOpen && !nested.length}
          onClick={() => onOpenChange(new Set(anyOpen ? [] : nested))}
        >
          {anyOpen ? <ChevronsDownUp size={15} /> : <ChevronsUpDown size={15} />}
        </button>
      </div>
      <div className={styles.scroll}>
        {reading && (
          <p className={styles.reading}>
            <Spinner size={12} />
            Still reading notes, so more may appear.
          </p>
        )}
        {!tree.length && !reading && (
          <p className={styles.empty}>No tags yet. Write #something in a note to add one.</p>
        )}
        <ul className={styles.list} role="tree" aria-label="Tags">
          {sortedTags(tree, sort).map((node) => (
            <TagRow key={node.tag} node={node} {...row} />
          ))}
        </ul>
      </div>
    </div>
  );
}

interface TagRowProps {
  node: TagNode;
  open: ReadonlySet<string>;
  sort: TagSort;
  onToggle: (tag: string) => void;
  onSearch: (tag: string) => void;
}

function TagRow({ node, ...row }: TagRowProps) {
  const { open, sort, onToggle, onSearch } = row;
  const nested = node.children.length > 0;
  const isOpen = nested && open.has(node.tag);
  return (
    <li role="treeitem" aria-expanded={nested ? isOpen : undefined} aria-selected={false}>
      <div className={styles.row}>
        {nested ? (
          <button
            type="button"
            className={styles.twist}
            aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${node.label}`}
            onClick={() => onToggle(node.tag)}
          >
            <ChevronRight size={12} className={isOpen ? styles.twistOpen : styles.twistIcon} />
          </button>
        ) : (
          <span className={styles.twist}>
            <Hash size={11} />
          </span>
        )}
        <button
          type="button"
          className={styles.name}
          title={`#${node.tag}`}
          onClick={() => onSearch(node.tag)}
        >
          <span className={styles.label}>{node.label}</span>
          <span className={styles.count}>{node.count}</span>
        </button>
      </div>
      {isOpen && (
        <ul className={styles.group} role="group">
          {sortedTags(node.children, sort).map((child) => (
            <TagRow key={child.tag} node={child} {...row} />
          ))}
        </ul>
      )}
    </li>
  );
}
