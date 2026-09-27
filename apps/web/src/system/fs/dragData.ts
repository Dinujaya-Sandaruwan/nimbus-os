/**
 * The paths a drag carries, in a private MIME type. Kept free of imports so
 * pages outside the desktop, like Code's workbench, can read drops too.
 */

/** MIME type used to drag paths between Files windows and the desktop. */
export const PATHS_MIME = 'application/x-nimbus-paths';

export function setDraggedPaths(data: DataTransfer, paths: string[]): void {
  data.setData(PATHS_MIME, JSON.stringify(paths));
  data.setData('text/plain', paths.join('\n'));
  data.effectAllowed = 'copyMove';
}

/** Paths being dragged, readable only on drop. */
export function draggedPaths(data: DataTransfer): string[] | null {
  const raw = data.getData(PATHS_MIME);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === 'string') : null;
  } catch {
    return null;
  }
}
