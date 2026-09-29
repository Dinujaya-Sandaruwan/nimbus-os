/** Asking where an export goes, and writing it there or downloading it. */
import { showDialog } from '@/stores/dialogs';
import { showSaveDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { basename, join } from '@/system/fs/paths';

/** Where an export goes: into the Linux file system, or the host computer's downloads. */
export type ExportDestination = 'files' | 'download';

export const DESTINATIONS: readonly { id: ExportDestination; label: string }[] = [
  { id: 'files', label: 'Save in Files' },
  { id: 'download', label: 'Download to This Computer' },
];

/** Hands an export to the browser to save in the host computer's downloads. */
export function downloadExport(name: string, data: Uint8Array, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The download has taken its copy by then.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

/** Exports start out in ~/Videos, beside imported footage. */
export function exportFolder(): string {
  return join(fs.home(), 'Videos');
}

/** `path` ending in `.extension`, whatever was typed. */
export function withExtension(path: string, extension: string): string {
  const dot = path.lastIndexOf('.');
  const slash = path.lastIndexOf('/');
  const stem = dot > slash + 1 ? path.slice(0, dot) : path;
  return `${stem}.${extension}`;
}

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
