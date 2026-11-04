/**
 * Which colour a note gets: the first of the vault's colour groups it matches,
 * as Obsidian does, or else one for the top-level folder it's in, if that's among the biggest.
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
 * A colour for each of the biggest top-level folders, biggest first, none of them shared: a
 * key with the same colour twice can't be read. Notes a vault's own group has claimed don't
 * count towards a folder's size. The colour goes by the folder's name rather than its place
 * in the list, so one more folder doesn't repaint the rest.
 */
export function folderColours(
  rels: Iterable<string>,
  groups: readonly GraphGroup[] = [],
): Map<string, string> {
  const sizes = new Map<string, number>();
  for (const rel of rels) {
    const folder = topFolder(rel);
    if (folder && !groups.some((group) => group.matches(rel))) {
      sizes.set(folder, (sizes.get(folder) ?? 0) + 1);
    }
  }
  const biggest = [...sizes]
    .sort(([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB))
    .slice(0, FOLDER_COLOURS.length)
    .map(([folder]) => folder);

  const slots = new Map<string, number>();
  const taken = new Set<number>();
  for (const folder of [...biggest].sort()) {
    let slot = hashOf(folder) % FOLDER_COLOURS.length;
    while (taken.has(slot)) slot = (slot + 1) % FOLDER_COLOURS.length;
    taken.add(slot);
    slots.set(folder, slot);
  }
  return new Map(biggest.map((folder) => [folder, FOLDER_COLOURS[slots.get(folder) ?? 0] ?? '']));
}

/** A function giving a note's colour, or null for the plain one. */
export function colourer(rels: Iterable<string>, groups: readonly GraphGroup[]) {
  const folders = folderColours(rels, groups);
  return (rel: string): string | null =>
    groups.find((group) => group.matches(rel))?.color ?? folders.get(topFolder(rel)) ?? null;
}

/** A line in the key: a colour, what it stands for, and the filter that shows just those. */
export interface LegendEntry {
  color: string;
  label: string;
  query: string;
  /** What it covers, where the label can't say. */
  title?: string;
}

/** The plain colour notes are drawn in, which paint.ts takes from the same token. */
const PLAIN_COLOUR = 'var(--text-secondary)';
const MOST_NAMED_IN_OTHER = 12;

/** Says what "Other" holds, so nobody has to guess where a folder went. */
function otherTitle(rels: readonly string[]): string {
  const folders = [...new Set(rels.map(topFolder))].filter(Boolean).map(quietName).sort();
  const named = folders.slice(0, MOST_NAMED_IN_OTHER);
  const parts = [
    ...named,
    ...(folders.length > named.length ? [`${String(folders.length - named.length)} more`] : []),
    ...(rels.some((rel) => !topFolder(rel)) ? ['notes at the top of the vault'] : []),
  ];
  return `In plain grey: ${parts.join(', ')}`;
}

/** What the colours in use mean: the vault's own groups, the biggest folders, then the rest. */
export function legendOf(rels: Iterable<string>, groups: readonly GraphGroup[]): LegendEntry[] {
  const all = [...rels];
  const folders = folderColours(all, groups);
  const entries: LegendEntry[] = [
    ...groups.map(({ query, color }) => ({ color, label: query, query })),
    ...[...folders].map(([folder, color]) => ({
      color,
      label: quietName(folder),
      query: `path:"${folder}/"`,
    })),
  ];
  const rest = all.filter(
    (rel) => !folders.has(topFolder(rel)) && !groups.some((group) => group.matches(rel)),
  );
  if (folders.size > 0 && rest.length > 0) {
    entries.push({
      color: PLAIN_COLOUR,
      label: 'Other',
      query: [...folders.keys()].map((folder) => `-path:"${folder}/"`).join(' '),
      title: otherTitle(rest),
    });
  }
  return entries;
}
