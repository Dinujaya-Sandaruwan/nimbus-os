/**
 * Dragging project items around Montage: from the Project panel into
 * bins, the Source monitor and the timeline; and effects from the Effects
 * panel onto clips. Ids travel in private MIME types so other apps ignore
 * them.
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

export const EFFECT_MIME = 'application/x-nimbus-montage-effect';

export function setDraggedEffect(data: DataTransfer, type: string): void {
  data.setData(EFFECT_MIME, type);
  data.effectAllowed = 'copy';
}

/** Whether a drag carries an effect (checked during dragover). */
export function carriesEffect(data: DataTransfer): boolean {
  return data.types.includes(EFFECT_MIME);
}

/** The dragged effect's type, readable once dropped. */
export function draggedEffect(data: DataTransfer): string | null {
  return data.getData(EFFECT_MIME) || null;
}
