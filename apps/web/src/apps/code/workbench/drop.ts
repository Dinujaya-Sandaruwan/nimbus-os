/**
 * Files and folders dragged in from the desktop or Files: files open in
 * editors, a folder opens as this window's workspace when it has none and
 * nothing unsaved, and in a new Code window otherwise.
 */
import {
  getService,
  IEditorService,
  IWorkingCopyService,
  IWorkspaceContextService,
} from '@codingame/monaco-vscode-api';
import { URI } from '@codingame/monaco-vscode-api/vscode/vs/base/common/uri';

import { draggedPaths, PATHS_MIME } from '@/system/fs/dragData';

import type { CodeHost } from '../host/types';
import { kindOf, reopenWith } from './workspace';

export function acceptDroppedPaths(host: CodeHost): void {
  // Captured before the workbench's own handlers, which don't know the type.
  const accept = (event: DragEvent) => {
    if (!event.dataTransfer?.types.includes(PATHS_MIME)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
  };
  window.addEventListener('dragenter', accept, true);
  window.addEventListener('dragover', accept, true);
  window.addEventListener(
    'drop',
    (event) => {
      const paths = event.dataTransfer && draggedPaths(event.dataTransfer);
      if (!paths) return;
      event.preventDefault();
      event.stopPropagation();
      void open(host, paths);
    },
    true,
  );
}

async function open(host: CodeHost, paths: string[]): Promise<void> {
  const kinds = await Promise.all(paths.map((path) => kindOf(host, path)));
  const files = paths.filter((_, i) => kinds[i] === 'file');
  const folders = paths.filter((_, i) => kinds[i] === 'directory');

  if (files.length > 0) {
    const editors = await getService(IEditorService);
    await editors.openEditors(files.map((path) => ({ resource: URI.file(path) })));
  }

  const [context, workingCopies] = await Promise.all([
    getService(IWorkspaceContextService),
    getService(IWorkingCopyService),
  ]);
  const reuse =
    files.length === 0 && context.getWorkspace().folders.length === 0 && !workingCopies.hasDirty;
  for (const [i, folder] of folders.entries()) {
    if (i === 0 && reuse) reopenWith(folder);
    else host.openWindow(folder);
  }
}
