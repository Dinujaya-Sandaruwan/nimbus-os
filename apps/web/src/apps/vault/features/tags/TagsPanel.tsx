import { ChevronRight, Hash } from 'lucide-react';
import { useState } from 'react';

import type { TagNode } from '../../shared/links';
import { Spinner } from '../../shared/ui';

import styles from './TagsPanel.module.css';

interface TagsPanelProps {
  tree: readonly TagNode[];
  /** Still reading notes, so more tags may turn up and counts may rise. */
  reading: boolean;
  onSearch: (tag: string) => void;
}

/** Every tag in the vault, nested by its slashes, each with how many notes have it. */
export function TagsPanel({ tree, reading, onSearch }: TagsPanelProps) {
  return (
    <div className={styles.panel}>
      {reading && (
        <p className={styles.reading}>
          <Spinner size={12} />
          Still reading notes, so more may appear.
        </p>
      )}
      {!tree.length && !reading && <p className={styles.empty}>No tags in this vault yet.</p>}
      <ul className={styles.list} role="tree" aria-label="Tags">
        {tree.map((node) => (
          <TagRow key={node.tag} node={node} depth={0} onSearch={onSearch} />
        ))}
      </ul>
    </div>
  );
}

function TagRow({
  node,
  depth,
  onSearch,
}: {
  node: TagNode;
  depth: number;
  onSearch: (tag: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const nested = node.children.length > 0;
  return (
    <li role="treeitem" aria-expanded={nested ? open : undefined} aria-selected={false}>
      <div className={styles.row} style={{ paddingLeft: 4 + depth * 14 }}>
        {nested ? (
          <button
            type="button"
            className={styles.twist}
            aria-label={open ? `Collapse ${node.label}` : `Expand ${node.label}`}
            onClick={() => setOpen(!open)}
          >
            <ChevronRight size={12} className={open ? styles.twistOpen : undefined} />
          </button>
        ) : (
          <span className={styles.twist}>
            <Hash size={11} />
          </span>
        )}
        <button type="button" className={styles.name} onClick={() => onSearch(node.tag)}>
          <span className={styles.label}>{node.label}</span>
          <span className={styles.count}>{node.count}</span>
        </button>
      </div>
      {nested && open && (
        <ul className={styles.list} role="group">
          {node.children.map((child) => (
            <TagRow key={child.tag} node={child} depth={depth + 1} onSearch={onSearch} />
          ))}
        </ul>
      )}
    </li>
  );
}
