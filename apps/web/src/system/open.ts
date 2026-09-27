/**
 * Opening files and folders with the right app, like double-clicking in
 * a file manager.
 */
import { APPS } from '@/apps/registry';
import type { AppManifest } from '@/apps/types';
import { notify } from '@/stores/notifications';

import { fs, type FileEntry } from './fs';
import { basename } from './fs/paths';
import { typeOfEntry } from './fs/types';
import { launchApp } from './launch';

/** Apps able to open an entry, best match first. */
export function appsFor(
  entry: Pick<FileEntry, 'name' | 'type' | 'mode' | 'targetType'>,
): AppManifest[] {
  const { category } = typeOfEntry(entry);
  if (category === 'folder')
    return APPS.filter(
      (app) => app.id === 'files' || app.id === 'terminal' || app.opens?.includes('folder'),
    );
  return APPS.filter((app) => app.opens?.includes(category));
}

/** Opens a web address in the Web app. */
export function openUrl(url: string): void {
  if (/^https?:\/\//i.test(url)) launchApp('web', { url });
}

/**
 * Click handler for links in app content: a plain click opens the link in
 * the Web app; clicks with a modifier keep the browser's own behaviour.
 */
export function openLinkInApp(event: React.MouseEvent<HTMLAnchorElement>): void {
  if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
    return;
  const href = event.currentTarget.href;
  if (!/^https?:\/\//i.test(href)) return;
  event.preventDefault();
  openUrl(href);
}

export function openWith(appId: string, path: string): void {
  launchApp(appId, { path });
}

/** Opens a folder (as the workspace) or a file in a new Code window. */
export function openInCode(path: string): void {
  launchApp('editor', { path });
}

export async function openPath(path: string): Promise<void> {
  const entry = await fs.stat(path);
  if (!entry) {
    notify({
      appId: 'files',
      title: 'File not found',
      body: `“${basename(path)}” no longer exists.`,
    });
    return;
  }
  const { category } = typeOfEntry(entry);
  if (category === 'folder') {
    launchApp('files', { path });
    return;
  }
  if (category === 'executable') {
    launchApp('terminal', { command: path });
    return;
  }
  const app = appsFor(entry)[0];
  if (app) {
    launchApp(app.id, { path });
    return;
  }
  const editor = APPS.find((a) => a.id === 'editor');
  notify({
    appId: 'files',
    title: 'No app can open this file',
    body: editor
      ? `Click to open “${entry.name}” in ${editor.name}.`
      : `“${entry.name}” has no default app.`,
    onClick: editor ? () => launchApp(editor.id, { path }) : undefined,
  });
}
