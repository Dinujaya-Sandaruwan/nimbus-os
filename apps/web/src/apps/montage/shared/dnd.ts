/**
 * Dragging project items around Montage: from the Project panel into
 * bins, the Source monitor and the timeline; and effects from the Effects
 * panel onto clips (presets too), transitions onto clip edges, and title templates
 * from Essential Graphics onto tracks. Ids travel in private MIME types so
 * other apps ignore them.
 */
import type { Id, TrackKind } from './model/types';

export const ITEMS_MIME = 'application/x-nimbus-montage-items';

/** Set when only the picture or only the sound is dragged, as from the Source monitor's handles. */
const ONLY_MIME = 'application/x-nimbus-montage-only';

export function setDraggedItems(data: DataTransfer, ids: readonly Id[], only?: TrackKind): void {
  data.setData(ITEMS_MIME, JSON.stringify(ids));
  if (only) data.setData(ONLY_MIME, only);
  data.effectAllowed = only ? 'copy' : 'copyMove';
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

/** Whether the drop keeps only the items' video or only their audio. */
export function draggedOnly(data: DataTransfer): TrackKind | null {
  const only = data.getData(ONLY_MIME);
  return only === 'video' || only === 'audio' ? only : null;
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

export const PRESET_MIME = 'application/x-nimbus-montage-preset';

export function setDraggedPreset(data: DataTransfer, id: Id): void {
  data.setData(PRESET_MIME, id);
  data.effectAllowed = 'copy';
}

/** Whether a drag carries an effect preset (checked during dragover). */
export function carriesPreset(data: DataTransfer): boolean {
  return data.types.includes(PRESET_MIME);
}

/** The dragged preset's id, readable once dropped. */
export function draggedPreset(data: DataTransfer): Id | null {
  return data.getData(PRESET_MIME) || null;
}

/** Transitions carry their kind in the MIME type, since only the types can be read before the drop. */
const TRANSITION_MIME: Record<TrackKind, string> = {
  video: 'application/x-nimbus-montage-video-transition',
  audio: 'application/x-nimbus-montage-audio-transition',
};

export function setDraggedTransition(data: DataTransfer, type: string, kind: TrackKind): void {
  data.setData(TRANSITION_MIME[kind], type);
  data.effectAllowed = 'copy';
}

/** The kind of transition a drag carries, if any (checked during dragover). */
export function carriedTransition(data: DataTransfer): TrackKind | null {
  if (data.types.includes(TRANSITION_MIME.video)) return 'video';
  if (data.types.includes(TRANSITION_MIME.audio)) return 'audio';
  return null;
}

/** The dragged transition's type, readable once dropped. */
export function draggedTransition(data: DataTransfer): string | null {
  return data.getData(TRANSITION_MIME.video) || data.getData(TRANSITION_MIME.audio) || null;
}

export const TEMPLATE_MIME = 'application/x-nimbus-montage-template';

export function setDraggedTemplate(data: DataTransfer, id: string): void {
  data.setData(TEMPLATE_MIME, id);
  data.effectAllowed = 'copy';
}

/** Whether a drag carries a title template (checked during dragover). */
export function carriesTemplate(data: DataTransfer): boolean {
  return data.types.includes(TEMPLATE_MIME);
}

/** The dragged template's id, readable once dropped. */
export function draggedTemplate(data: DataTransfer): string | null {
  return data.getData(TEMPLATE_MIME) || null;
}
