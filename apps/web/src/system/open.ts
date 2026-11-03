/**
 * Opening files and folders with the right app, like double-clicking in
 * a file manager.
 */
import { APPS } from '@/apps/registry';
import type { AppManifest } from '@/apps/types';
import { notify } from '@/stores/notifications';

import { fs, type FileEntry } from './fs';
import { basename } from './fs/paths';
import { typeOfEntry, type FileCategory } from './fs/types';
import { launchApp } from './launch';
import { isVaultFolder } from './vaults';

/** Apps able to open an entry, best match first. */
export function appsFor(
  entry: Pick<FileEntry, 'name' | 'type' | 'mode' | 'targetType'>,
): AppManifest[] {
  const { category } = typeOfEntry(entry);
  if (category === 'folder')
    return APPS.filter(
      (app) => app.id === 'files' || app.id === 'terminal' || app.opens?.includes('folder'),
    );
  return rankApps(APPS, category);
}

/**
 * The apps among `apps` that open files of `category`: those that prefer
 * it first, then the rest, each in the order given.
 */
export function rankApps(apps: readonly AppManifest[], category: FileCategory): AppManifest[] {
  const able = apps.filter((app) => app.opens?.includes(category));
  const prefer = (app: AppManifest) => app.prefers?.includes(category) ?? false;
  return [...able.filter(prefer), ...able.filter((app) => !prefer(app))];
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

/** Whether an app opens files or folders, and so takes them dropped on its icon. */
export function opensPaths(app: AppManifest): boolean {
  return app.id === 'files' || app.id === 'terminal' || (app.opens?.length ?? 0) > 0;
}

/** Opens each of `paths` the app can open with it, telling the user if it can open none. */
export async function openAllWith(app: AppManifest, paths: string[]): Promise<void> {
  const entries = await Promise.all(paths.map((path) => fs.stat(path).catch(() => null)));
  const opened = entries.filter(
    (entry): entry is FileEntry => !!entry && appsFor(entry).some((a) => a.id === app.id),
  );
  for (const entry of opened) openWith(app.id, entry.path);
  if (opened.length === 0 && entries.some(Boolean)) {
    notify({
      appId: app.id,
      title: `${app.name} can't open this`,
      body:
        paths.length === 1
          ? `“${basename(paths[0] ?? '')}” isn't something ${app.name} opens.`
          : `None of these items are something ${app.name} opens.`,
    });
  }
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
    launchApp((await isVaultFolder(path)) ? 'vault' : 'files', { path });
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
