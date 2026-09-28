/**
 * The Effects panel: every effect and transition in folders, with a
 * search. Drag an effect onto a clip in the Timeline, or double-click it
 * (or press Enter) to apply it to the selected clips. Drag a transition
 * onto a clip's end; double-clicking one swaps the selected transition
 * for it, and right-click makes it the default that Ctrl+D applies.
 */
import { ChevronRight, Folder, Search, Sparkles, SquareSplitHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { applyToSelection } from '../../shared/commands/effects';
import {
  replaceTransition,
  selectedTransitionRef,
  setDefaultTransition,
} from '../../shared/commands/transitions';
import { setDraggedEffect, setDraggedTransition } from '../../shared/dnd';
import { allEffects } from '../../shared/effects/registry';
import { allTransitions } from '../../shared/transitions/registry';
import { useMontage, useMontageStore } from '../../shared/store/store';
import styles from './Effects.module.css';
import { effectTree, type TreeEntry } from './tree';

interface EntryProps {
  entry: TreeEntry;
  chosen: boolean;
  isDefault: boolean;
  onChoose: () => void;
  onApply: () => void;
}

function EntryRow({ entry, chosen, isDefault, onChoose, onApply }: EntryProps) {
  const store = useMontageStore();
  const transition = entry.kind === 'transition';
  return (
    <button
      type="button"
      role="treeitem"
      className={styles.row}
      style={{ paddingLeft: 6 + 2 * 14 + 12 }}
      aria-selected={chosen}
      data-default={isDefault || undefined}
      draggable
      title={
        transition
          ? 'Drag onto the end of a clip, or double-click to replace the selected transition'
          : 'Drag onto a clip, or double-click to apply to the selected clips'
      }
      onDragStart={(event) => {
        if (transition) setDraggedTransition(event.dataTransfer, entry.type, entry.category);
        else setDraggedEffect(event.dataTransfer, entry.type);
      }}
      onClick={onChoose}
      onDoubleClick={onApply}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        onApply();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        if (!transition) return;
        onChoose();
        openContextMenu(event, [
          {
            label: 'Set Selected as Default Transition',
            disabled: isDefault,
            onSelect: () => {
              setDefaultTransition(store, entry.type);
            },
          },
        ]);
      }}
    >
      {transition ? (
        <SquareSplitHorizontal size={12} className={styles.icon} />
      ) : (
        <Sparkles size={12} className={styles.icon} />
      )}
      {entry.name}
    </button>
  );
}

export function EffectsPanel() {
  const store = useMontageStore();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(['video']));
  const [chosen, setChosen] = useState<string | null>(null);
  const defaults = useMontage((s) => s.defaultTransitions);
  const tree = useMemo(() => effectTree(allEffects(), allTransitions(), query), [query]);
  // While searching every folder with a match is open.
  const isOpen = (id: string) => Boolean(query.trim()) || open.has(id);
  const toggle = (id: string) => {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const apply = (entry: TreeEntry) => {
    if (entry.kind === 'effect') {
      applyToSelection(store, entry.type);
      return;
    }
    const selected = selectedTransitionRef(store);
    if (selected) replaceTransition(store, selected.transition.id, entry.type);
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
                    group.entries.map((entry) => (
                      <EntryRow
                        key={entry.type}
                        entry={entry}
                        chosen={chosen === entry.type}
                        isDefault={defaults[entry.category] === entry.type}
                        onChoose={() => {
                          setChosen(entry.type);
                        }}
                        onApply={() => {
                          apply(entry);
                        }}
                      />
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
