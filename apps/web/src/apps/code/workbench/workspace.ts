/**
 * What a Code window opens: the `path` in its page's address, a folder
 * (as the workspace) or a file (in an editor, with no workspace).
 */
import type { IWorkspace } from '@codingame/monaco-vscode-api';
import { URI } from '@codingame/monaco-vscode-api/vscode/vs/base/common/uri';

import type { CodeHost } from '../host/types';

export interface WindowTarget {
  workspace: IWorkspace;
  /** A file to show when the window opens. */
  file?: URI;
}

/** Whether a path is a folder or a file, following links; undefined if neither. */
export async function kindOf(
  host: CodeHost,
  path: string,
): Promise<'directory' | 'file' | undefined> {
  const entry = await host.fs.stat(path).catch(() => null);
  const type = entry?.type === 'symlink' ? entry.targetType : entry?.type;
  return type === 'directory' || type === 'file' ? type : undefined;
}

export async function resolveTarget(host: CodeHost, path: string | null): Promise<WindowTarget> {
  if (!path) return { workspace: undefined };
  const type = await kindOf(host, path);
  if (type === 'directory') return { workspace: { folderUri: URI.file(path) } };
  if (type === 'file') return { workspace: undefined, file: URI.file(path) };
  return { workspace: undefined };
}

/** The folder or file a workspace-to-open names, as a path. */
export function workspacePath(workspace: IWorkspace): string | undefined {
  if (!workspace) return undefined;
  const uri = 'folderUri' in workspace ? workspace.folderUri : workspace.workspaceUri;
  return uri.scheme === 'file' ? uri.path : undefined;
}

/** Shows another folder in this window, by reloading it with a new address. */
export function reopenWith(path: string | undefined): void {
  const url = new URL(window.location.href);
  if (path) url.searchParams.set('path', path);
  else url.searchParams.delete('path');
  window.location.replace(url);
}
