/**
 * The Effects panel: every effect and transition in folders, with a
 * search, and the favourites and saved presets in folders of their own.
 * Drag an effect or preset onto a clip in the Timeline, or double-click it
 * (or press Enter) to apply it to the selected clips. Drag a transition
 * onto a clip's end; double-clicking one swaps the selected transition for
 * it. Right-click adds one to the favourites, makes a transition the
 * default that Ctrl+D applies, or renames or deletes a preset.
 */
import {
  Bookmark,
  ChevronRight,
  Folder,
  Search,
  Sparkles,
  SquareSplitHorizontal,
  Star,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { applyPresetToSelection, applyToSelection } from '../../shared/commands/effects';
import {
  replaceTransition,
  selectedTransitionRef,
  setDefaultTransition,
} from '../../shared/commands/transitions';
import { setDraggedEffect, setDraggedPreset, setDraggedTransition } from '../../shared/dnd';
import { favouriteKey, useEffectLibrary } from '../../shared/effects/library';
import { allEffects } from '../../shared/effects/registry';
import { allTransitions } from '../../shared/transitions/registry';
import { useMontage, useMontageStore } from '../../shared/store/store';
import styles from './Effects.module.css';
import { effectTree, type TreeEntry } from './tree';

interface EntryProps {
  entry: TreeEntry;
  /** Folders it sits in. */
  depth: number;
  chosen: boolean;
  isDefault: boolean;
  onChoose: () => void;
  onApply: () => void;
}

const TITLES: Record<TreeEntry['kind'], string> = {
  effect: 'Drag onto a clip, or double-click to apply to the selected clips',
  transition: 'Drag onto the end of a clip, or double-click to replace the selected transition',
  preset: 'Drag onto a clip, or double-click to apply to the selected clips',
};

const ICONS: Record<TreeEntry['kind'], React.ReactNode> = {
  effect: <Sparkles size={12} className={styles.icon} />,
  transition: <SquareSplitHorizontal size={12} className={styles.icon} />,
  preset: <Bookmark size={12} className={styles.icon} />,
};

function presetMenu(store: ReturnType<typeof useMontageStore>, id: string): MenuEntry[] {
  return [
    {
      label: 'Rename…',
      onSelect: () => {
        store.getState().set({ dialog: { kind: 'rename-preset', presetId: id } });
      },
    },
    {
      label: 'Delete',
      onSelect: () => {
        useEffectLibrary.getState().removePreset(id);
      },
    },
  ];
}

function EntryRow({ entry, depth, chosen, isDefault, onChoose, onApply }: EntryProps) {
  const store = useMontageStore();
  const transition = entry.kind === 'transition';
  const key = entry.kind === 'preset' ? '' : favouriteKey(entry.kind, entry.type);
  const favourite = useEffectLibrary((s) => s.favourites.includes(key));
  return (
    <button
      type="button"
      role="treeitem"
      className={styles.row}
      style={{ paddingLeft: 6 + depth * 14 + 12 }}
      aria-selected={chosen}
      data-default={isDefault || undefined}
      draggable
      title={TITLES[entry.kind]}
      onDragStart={(event) => {
        if (entry.kind === 'preset') setDraggedPreset(event.dataTransfer, entry.type);
        else if (transition) setDraggedTransition(event.dataTransfer, entry.type, entry.category);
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
        onChoose();
        if (entry.kind === 'preset') {
          openContextMenu(event, presetMenu(store, entry.type));
          return;
        }
        const entries: MenuEntry[] = [
          {
            label: favourite ? 'Remove from Favourites' : 'Add to Favourites',
            onSelect: () => {
              useEffectLibrary.getState().toggleFavourite(key);
            },
          },
        ];
        if (transition)
          entries.push({
            label: 'Set Selected as Default Transition',
            disabled: isDefault,
            onSelect: () => {
              setDefaultTransition(store, entry.type);
            },
          });
        openContextMenu(event, entries);
      }}
    >
      {ICONS[entry.kind]}
      {entry.name}
    </button>
  );
}

export function EffectsPanel() {
  const store = useMontageStore();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<ReadonlySet<string>>(
    () => new Set(['favourites', 'presets', 'video']),
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const defaults = useMontage((s) => s.defaultTransitions);
  const favourites = useEffectLibrary((s) => s.favourites);
  const presets = useEffectLibrary((s) => s.presets);
  const tree = useMemo(
    () => effectTree(allEffects(), allTransitions(), query, favourites, presets),
    [query, favourites, presets],
  );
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
    if (entry.kind === 'preset') {
      applyPresetToSelection(store, entry.type);
      return;
    }
    const selected = selectedTransitionRef(store);
    if (selected) replaceTransition(store, selected.transition.id, entry.type);
  };

  const entryRow = (entry: TreeEntry, depth: number) => (
    <EntryRow
      key={entry.type}
      entry={entry}
      depth={depth}
      chosen={chosen === entry.type}
      isDefault={defaults[entry.category] === entry.type}
      onChoose={() => {
        setChosen(entry.type);
      }}
      onApply={() => {
        apply(entry);
      }}
    />
  );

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
      {id === 'favourites' ? (
        <Star size={13} className={styles.icon} />
      ) : id === 'presets' ? (
        <Bookmark size={13} className={styles.icon} />
      ) : (
        <Folder size={13} className={styles.icon} />
      )}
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
            {isOpen(category.id) && category.entries.map((entry) => entryRow(entry, 1))}
            {isOpen(category.id) &&
              category.groups.map((group) => (
                <div key={group.id} role="group">
                  {folder(group.id, group.name, 1)}
                  {isOpen(group.id) && group.entries.map((entry) => entryRow(entry, 2))}
                </div>
              ))}
          </div>
        ))}
        {!tree.length && <div className={styles.empty}>No effects match “{query}”.</div>}
      </div>
    </div>
  );
}
