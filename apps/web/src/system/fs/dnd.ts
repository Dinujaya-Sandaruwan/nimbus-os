/**
 * Dragging files between Files windows, the desktop and the dock. Paths
 * travel in a private MIME type; files dragged in from the host computer
 * arrive as regular `Files` and are uploaded, folders included.
 */
import { draggedPaths, PATHS_MIME } from './dragData';
import { importEntries, importFiles, transfer } from './operations';

export { draggedPaths, PATHS_MIME, setDraggedPaths } from './dragData';

/** Whether a drag carries paths or host files (checked during dragover). */
export function carriesFiles(data: DataTransfer): boolean {
  return data.types.includes(PATHS_MIME) || data.types.includes('Files');
}

/**
 * The dropped host files and folders as entries, or null when some item
 * has none. Must run during the drop event: the items are emptied once it
 * ends.
 */
function hostEntries(data: DataTransfer): FileSystemEntry[] | null {
  const entries = [...data.items]
    .filter((item) => item.kind === 'file')
    .map((item) => item.webkitGetAsEntry());
  return entries.length && entries.every((entry) => entry !== null) ? entries : null;
}

/**
 * Moves (or with `copy`, copies) dragged paths into `dir`, or uploads host
 * files and folders. Returns the new paths.
 */
export async function dropInto(data: DataTransfer, dir: string, copy: boolean): Promise<string[]> {
  const paths = draggedPaths(data);
  if (paths) return transfer(paths, dir, copy ? 'copy' : 'move');
  const entries = hostEntries(data);
  if (entries) return importEntries(entries, dir);
  if (data.files.length) return importFiles([...data.files], dir);
  return [];
}
