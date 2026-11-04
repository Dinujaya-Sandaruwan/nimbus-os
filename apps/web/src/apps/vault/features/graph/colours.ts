/**
 * Which colour a note gets: the first of the vault's colour groups it matches,
 * as Obsidian does, or else one for the top-level folder it's in.
 */

import { quietName } from '../../shared/resolve';

/**
 * Chosen by computing how far apart they are rather than by eye, because any two can land
 * side by side: every pair stays apart in normal vision (OKLab distance 17 or more) and in
 * red-green colour blindness (about 10 or more). Ten can't do both, hence eight, with some
 * lighter and some darker because hue alone runs out. Mid-toned, so each reads on both the
 * light and the dark background; the key names them in words.
 */
const FOLDER_COLOURS = [
  '#30aff8',
  '#a7611b',
  '#249c74',
  '#ad215f',
  '#b3a90f',
  '#2e64a6',
  '#f070be',
  '#9867e1',
];

/** A colour group from the vault's graph settings, made ready to ask of a note. */
export interface GraphGroup {
  query: string;
  color: string;
  matches: (rel: string) => boolean;
}

/** The folder a note sits under at the top of the vault; '' for one at the top itself. */
export const topFolder = (rel: string) => {
  const slash = rel.indexOf('/');
  return slash === -1 ? '' : rel.slice(0, slash);
};

function hashOf(text: string): number {
  let hash = 0;
  for (let at = 0; at < text.length; at++) hash = (hash * 31 + text.charCodeAt(at)) | 0;
  return Math.abs(hash);
}

/**
 * A colour for each top-level folder. It goes by the folder's name rather than its
 * place in the list, so adding a folder doesn't repaint the rest. Two folders only
 * share a colour once every colour is in use.
 */
export function folderColours(rels: Iterable<string>): Map<string, string> {
  const folders = new Set<string>();
  for (const rel of rels) {
    const folder = topFolder(rel);
    if (folder) folders.add(folder);
  }
  const colours = new Map<string, string>();
  const taken = new Set<number>();
  for (const folder of [...folders].sort()) {
    let slot = hashOf(folder) % FOLDER_COLOURS.length;
    if (taken.size < FOLDER_COLOURS.length) {
      while (taken.has(slot)) slot = (slot + 1) % FOLDER_COLOURS.length;
    }
    taken.add(slot);
    colours.set(folder, FOLDER_COLOURS[slot] ?? '');
  }
  return colours;
}

/** A function giving a note's colour, or null for the plain one. */
export function colourer(rels: Iterable<string>, groups: readonly GraphGroup[]) {
  const folders = folderColours(rels);
  return (rel: string): string | null =>
    groups.find((group) => group.matches(rel))?.color ?? folders.get(topFolder(rel)) ?? null;
}

/** A line in the key: a colour, what it stands for, and the filter that shows just those. */
export interface LegendEntry {
  color: string;
  label: string;
  query: string;
}

/** What the colours in use mean, the vault's own groups first. */
export function legendOf(rels: Iterable<string>, groups: readonly GraphGroup[]): LegendEntry[] {
  return [
    ...groups.map(({ query, color }) => ({ color, label: query, query })),
    ...[...folderColours(rels)].map(([folder, color]) => ({
      color,
      label: quietName(folder),
      query: `path:"${folder}/"`,
    })),
  ];
}
