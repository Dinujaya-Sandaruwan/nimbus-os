/**
 * The Effects panel: every effect in folders, with a search. Drag one onto
 * a clip in the Timeline, or double-click it (or press Enter) to apply it
 * to the selected clips.
 */
import { ChevronRight, Folder, Search, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';

import { applyToSelection } from '../../shared/commands/effects';
import { setDraggedEffect } from '../../shared/dnd';
import { allEffects } from '../../shared/effects/registry';
import { useMontageStore } from '../../shared/store/store';
import styles from './Effects.module.css';
import { effectTree } from './tree';

export function EffectsPanel() {
  const store = useMontageStore();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(['video']));
  const [chosen, setChosen] = useState<string | null>(null);
  const tree = useMemo(() => effectTree(allEffects(), query), [query]);
  // While searching every folder with a match is open.
  const isOpen = (id: string) => Boolean(query.trim()) || open.has(id);
  const toggle = (id: string) => {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const folder = (id: string, name: string, depth: number) => (
    <button
      type="button"
      className={styles.row}
      style={{ paddingLeft: 6 + depth * 14 }}
      aria-expanded={isOpen(id)}
      onClick={() => {
        toggle(id);
      }}
    >
      <ChevronRight size={12} className={styles.chevron} />
      <Folder size={13} className={styles.icon} />
      {name}
    </button>
  );

  return (
    <div className={styles.panel}>
      <div className={styles.bar}>
        <label className={styles.search}>
          <Search size={12} />
          <input
            type="search"
            placeholder="Search"
            aria-label="Search effects"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
            onKeyDown={(event) => {
              event.stopPropagation();
            }}
          />
        </label>
      </div>
      <div className={styles.tree} role="tree" aria-label="Effects">
        {tree.map((category) => (
          <div key={category.id} role="group">
            {folder(category.id, category.name, 0)}
            {isOpen(category.id) &&
              category.groups.map((group) => (
                <div key={group.id} role="group">
                  {folder(group.id, group.name, 1)}
                  {isOpen(group.id) &&
                    group.effects.map((def) => (
                      <button
                        key={def.type}
                        type="button"
                        role="treeitem"
                        className={styles.row}
                        style={{ paddingLeft: 6 + 2 * 14 + 12 }}
                        aria-selected={chosen === def.type}
                        draggable
                        title="Drag onto a clip, or double-click to apply to the selected clips"
                        onDragStart={(event) => {
                          setDraggedEffect(event.dataTransfer, def.type);
                        }}
                        onClick={() => {
                          setChosen(def.type);
                        }}
                        onDoubleClick={() => {
                          applyToSelection(store, def.type);
                        }}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter') return;
                          event.preventDefault();
                          applyToSelection(store, def.type);
                        }}
                      >
                        <Sparkles size={12} className={styles.icon} />
                        {def.name}
                      </button>
                    ))}
                </div>
              ))}
          </div>
        ))}
        {!tree.length && <div className={styles.empty}>No effects match “{query}”.</div>}
      </div>
    </div>
  );
}
