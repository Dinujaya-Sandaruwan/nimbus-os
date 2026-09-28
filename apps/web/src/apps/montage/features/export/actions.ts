/** Asking where an export goes, and writing it there. */
import { showDialog } from '@/stores/dialogs';
import { showSaveDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { basename } from '@/system/fs/paths';

import { exportFolder, withExtension } from './paths';

/** Asks where to save; null when cancelled. */
export async function chooseExportPath(
  windowId: string,
  name: string,
  extension: string,
  title: string,
): Promise<string | null> {
  const chosen = await showSaveDialog({
    windowId,
    title,
    directory: exportFolder(),
    defaultName: name,
    acceptLabel: 'Export',
  });
  return chosen && withExtension(chosen, extension);
}

export async function writeExport(path: string, data: Uint8Array): Promise<void> {
  await fs.write(path, data);
}

export async function reportExportError(windowId: string, path: string, error: unknown) {
  await showDialog({
    title: `“${basename(path)}” couldn’t be exported`,
    message: error instanceof Error ? error.message : String(error),
    windowId,
    buttons: [{ label: 'OK', value: undefined, role: 'default' }],
  });
}
