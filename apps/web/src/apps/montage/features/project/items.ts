/**
 * Edits the Project panel makes to the project's items: new bins,
 * renaming, labels, moving between bins and deleting. Each returns a new
 * project and leaves the old one untouched, so it can be undone.
 */
import { createBin } from '../../shared/model/create';
import type { LabelColor } from '../../shared/model/labels';
import { allClips, isInside } from '../../shared/model/lookup';
import type { Bin, Id, Project, ProjectItem, Sequence, Track } from '../../shared/model/types';

/** `base`, or `base 2`, `base 3`… whichever no sibling in the bin uses yet. */
export function uniqueName(project: Project, base: string, binId: Id | null): string {
  const taken = new Set(
    Object.values(project.items)
      .filter((item) => item.binId === binId)
      .map((item) => item.name),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const name = `${base} ${String(n)}`;
    if (!taken.has(name)) return name;
  }
}

export function addItems(project: Project, items: ProjectItem[]): Project {
  if (!items.length) return project;
  const added = Object.fromEntries(items.map((item) => [item.id, item]));
  return { ...project, items: { ...project.items, ...added } };
}

export function newBin(
  project: Project,
  binId: Id | null,
  name = 'New Bin',
): { project: Project; bin: Bin } {
  const bin = createBin(uniqueName(project, name, binId), binId);
  return { project: addItems(project, [bin]), bin };
}

function updateItems(
  project: Project,
  ids: readonly Id[],
  update: (item: ProjectItem) => ProjectItem,
): Project {
  let items: Record<Id, ProjectItem> | null = null;
  for (const id of ids) {
    const item = project.items[id];
    if (!item) continue;
    const next = update(item);
    if (next === item) continue;
    items ??= { ...project.items };
    items[id] = next;
  }
  return items ? { ...project, items } : project;
}

export function renameItem(project: Project, id: Id, name: string): Project {
  const trimmed = name.trim();
  if (!trimmed) return project;
  return updateItems(project, [id], (item) =>
    item.name === trimmed ? item : { ...item, name: trimmed },
  );
}

export function setLabel(project: Project, ids: readonly Id[], label: LabelColor): Project {
  return updateItems(project, ids, (item) => (item.label === label ? item : { ...item, label }));
}

/**
 * Moves items into a bin (null for the top level). A bin can't go inside
 * itself or one of its own bins, so those are left where they are.
 */
export function moveItems(project: Project, ids: readonly Id[], binId: Id | null): Project {
  return updateItems(project, ids, (item) => {
    if (item.binId === binId) return item;
    if (binId && isInside(project, binId, item.id)) return item;
    return { ...item, binId };
  });
}

/** The items and everything inside the bins among them. */
export function withContents(project: Project, ids: readonly Id[]): Set<Id> {
  const all = new Set(ids.filter((id) => id in project.items));
  for (const item of Object.values(project.items)) {
    for (const id of all) {
      if (isInside(project, item.id, id)) {
        all.add(item.id);
        break;
      }
    }
  }
  return all;
}

/** How many timeline clips play one of `ids`, across every sequence. */
export function countUses(project: Project, ids: ReadonlySet<Id>): number {
  let uses = 0;
  for (const item of Object.values(project.items)) {
    if (item.kind !== 'sequence' || ids.has(item.id)) continue;
    uses += allClips(item).filter(({ clip }) => ids.has(clip.sourceId)).length;
  }
  return uses;
}

function withoutClipsOf(sequence: Sequence, ids: ReadonlySet<Id>): Sequence {
  const clean = (track: Track): Track =>
    track.clips.some((clip) => ids.has(clip.sourceId))
      ? { ...track, clips: track.clips.filter((clip) => !ids.has(clip.sourceId)) }
      : track;
  const videoTracks = sequence.videoTracks.map(clean);
  const audioTracks = sequence.audioTracks.map(clean);
  const changed =
    videoTracks.some((t, i) => t !== sequence.videoTracks[i]) ||
    audioTracks.some((t, i) => t !== sequence.audioTracks[i]);
  return changed ? { ...sequence, videoTracks, audioTracks } : sequence;
}

/**
 * Deletes items, the contents of any bins among them, and the timeline
 * clips that played them.
 */
export function deleteItems(project: Project, ids: readonly Id[]): Project {
  const doomed = withContents(project, ids);
  if (!doomed.size) return project;
  const items: Record<Id, ProjectItem> = {};
  for (const [id, item] of Object.entries(project.items)) {
    if (doomed.has(id)) continue;
    items[id] = item.kind === 'sequence' ? withoutClipsOf(item, doomed) : item;
  }
  return { ...project, items };
}
