/**
 * Dragging files between Files windows, the desktop and the dock. Paths
 * travel in a private MIME type; files dragged in from the host computer
 * arrive as regular `Files` and are uploaded.
 */
import { importFiles, transfer } from './operations';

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

/** Whether a drag carries paths or host files (checked during dragover). */
export function carriesFiles(data: DataTransfer): boolean {
  return data.types.includes(PATHS_MIME) || data.types.includes('Files');
}

/**
 * Moves (or with `copy`, copies) dragged paths into `dir`, or uploads host
 * files. Returns the new paths.
 */
export async function dropInto(data: DataTransfer, dir: string, copy: boolean): Promise<string[]> {
  const paths = draggedPaths(data);
  if (paths) return transfer(paths, dir, copy ? 'copy' : 'move');
  if (data.files.length) return importFiles([...data.files], dir);
  return [];
}
