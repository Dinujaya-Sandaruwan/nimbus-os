/**
 * The Effects panel's folders: each category of effects, then Premiere's
 * groups within it (Blur & Sharpen, Keying…), sorted by name. A search
 * keeps only the effects whose names match, with the folders holding them.
 */
import type { EffectDef } from '../../shared/effects/types';

export interface EffectFolder {
  /** Stable across renders, for remembering which folders are open. */
  id: string;
  name: string;
  groups: { id: string; name: string; effects: EffectDef[] }[];
}

const CATEGORIES = [
  { category: 'video', name: 'Video Effects' },
  { category: 'audio', name: 'Audio Effects' },
] as const;

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export function effectTree(defs: readonly EffectDef[], query = ''): EffectFolder[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (def: EffectDef) =>
    words.every((word) => `${def.name} ${def.group}`.toLowerCase().includes(word));
  return CATEGORIES.map(({ category, name }) => {
    const groups = new Map<string, EffectDef[]>();
    for (const def of defs) {
      if (def.intrinsic || def.category !== category || !matches(def)) continue;
      groups.set(def.group, [...(groups.get(def.group) ?? []), def]);
    }
    return {
      id: category,
      name,
      groups: [...groups]
        .map(([group, effects]) => ({
          id: `${category}/${group}`,
          name: group,
          effects: effects.sort(byName),
        }))
        .sort(byName),
    };
  }).filter((folder) => folder.groups.length > 0 || !words.length);
}
