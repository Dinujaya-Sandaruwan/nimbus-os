/**
 * Dragging project items around Montage: from the Project panel into
 * bins, the Source monitor and the timeline. Ids travel in a private MIME
 * type so other apps ignore them.
 */
import type { Id } from './model/types';

export const ITEMS_MIME = 'application/x-nimbus-montage-items';

export function setDraggedItems(data: DataTransfer, ids: readonly Id[]): void {
  data.setData(ITEMS_MIME, JSON.stringify(ids));
  data.effectAllowed = 'copyMove';
}

/** Whether a drag carries project items (checked during dragover). */
export function carriesItems(data: DataTransfer): boolean {
  return data.types.includes(ITEMS_MIME);
}

/** The dragged item ids, readable once dropped. */
export function draggedItems(data: DataTransfer): Id[] {
  try {
    const ids: unknown = JSON.parse(data.getData(ITEMS_MIME) || '[]');
    return Array.isArray(ids) ? ids.filter((id): id is Id => typeof id === 'string') : [];
  } catch {
    return [];
  }
}
