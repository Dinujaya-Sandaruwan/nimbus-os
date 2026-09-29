/**
 * The Effects panel's folders: the favourites and saved presets, then each category of
 * effects and transitions with Premiere's groups within it (Blur & Sharpen,
 * Dissolve…), sorted by name. A search keeps only the entries whose names
 * match, with the folders holding them.
 */
import type { EffectPreset } from '../../shared/edit/presets';
import type { EffectDef } from '../../shared/effects/types';
import type { TrackKind } from '../../shared/model/types';
import { favouriteKey } from '../../shared/effects/library';
import type { TransitionDef } from '../../shared/transitions/types';

export interface TreeEntry {
  kind: 'effect' | 'transition' | 'preset';
  category: TrackKind;
  /** The effect's or transition's type, or the preset's id. */
  type: string;
  name: string;
}

export interface EffectFolder {
  /** Stable across renders, for remembering which folders are open. */
  id: string;
  name: string;
  groups: { id: string; name: string; entries: TreeEntry[] }[];
  /** Entries straight in the folder, as the favourites and presets are. */
  entries: TreeEntry[];
}

/** In Premiere's order. */
const CATEGORIES = [
  { id: 'audio', kind: 'effect', category: 'audio', name: 'Audio Effects' },
  { id: 'audio-transitions', kind: 'transition', category: 'audio', name: 'Audio Transitions' },
  { id: 'video', kind: 'effect', category: 'video', name: 'Video Effects' },
  { id: 'video-transitions', kind: 'transition', category: 'video', name: 'Video Transitions' },
] as const;

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export function effectTree(
  effects: readonly EffectDef[],
  transitions: readonly TransitionDef[],
  query = '',
  favourites: readonly string[] = [],
  presets: readonly EffectPreset[] = [],
): EffectFolder[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (def: { name: string; group?: string }) =>
    words.every((word) => `${def.name} ${def.group ?? ''}`.toLowerCase().includes(word));
  const all = [
    ...effects.filter((d) => !d.intrinsic).map((d) => ({ ...d, kind: 'effect' as const })),
    ...transitions.map((d) => ({ ...d, kind: 'transition' as const })),
  ];
  const liked = all
    .filter((def) => favourites.includes(favouriteKey(def.kind, def.type)) && matches(def))
    .map((def) => ({ kind: def.kind, category: def.category, type: def.type, name: def.name }))
    .sort(byName);
  const saved = presets
    .filter(matches)
    .map((p): TreeEntry => ({ kind: 'preset', category: p.category, type: p.id, name: p.name }))
    .sort(byName);
  const folders = CATEGORIES.map(({ id, kind, category, name }): EffectFolder => {
    const groups = new Map<string, TreeEntry[]>();
    for (const def of all) {
      if (def.kind !== kind || def.category !== category || !matches(def)) continue;
      const entry = { kind, category, type: def.type, name: def.name };
      groups.set(def.group, [...(groups.get(def.group) ?? []), entry]);
    }
    return {
      id,
      name,
      groups: [...groups]
        .map(([group, entries]) => ({
          id: `${id}/${group}`,
          name: group,
          entries: entries.sort(byName),
        }))
        .sort(byName),
      entries: [],
    };
  }).filter((folder) => folder.groups.length > 0 || !words.length);
  const own = (id: string, name: string, entries: TreeEntry[]): EffectFolder[] =>
    entries.length ? [{ id, name, groups: [], entries }] : [];
  return [
    ...own('favourites', 'Favourites', liked),
    ...own('presets', 'Presets', saved),
    ...folders,
  ];
}
