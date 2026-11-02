/**
 * Items made from other items: subclips, which cover part of a media
 * file. Sequences made from a clip are in shared/edit/new-sequence.ts.
 */
import { newId } from '../../shared/model/create';
import { addItems, uniqueName } from '../../shared/model/items';
import { markedRange } from '../../shared/model/sources';
import type { Id, MediaItem, Project, ProjectItem, SourceItem } from '../../shared/model/types';

/** Whether a subclip can be made of the item: a video or audio file with some length. */
export function canSubclip(item: ProjectItem | undefined): item is MediaItem {
  if (item?.kind !== 'media' || item.info.still) return false;
  const { start, end } = markedRange(item);
  return end > start;
}

/**
 * A subclip of the part between the item's in and out marks, beside it in
 * its bin. The marks stay on the original.
 */
export function makeSubclip(
  project: Project,
  item: MediaItem,
): { project: Project; subclip: MediaItem } {
  const subclip: MediaItem = {
    ...item,
    id: newId(),
    name: uniqueName(project, `${item.name}.Subclip`, item.binId),
    range: markedRange(item),
    inPoint: null,
    outPoint: null,
    markers: item.markers.map((marker) => ({ ...marker, id: newId() })),
  };
  return { project: addItems(project, [subclip]), subclip };
}

/** Items among `ids` a sequence can be made from. */
export function sequenceSources(project: Project, ids: readonly Id[]): SourceItem[] {
  return ids
    .map((id) => project.items[id])
    .filter((item): item is SourceItem => item !== undefined && item.kind !== 'bin');
}
