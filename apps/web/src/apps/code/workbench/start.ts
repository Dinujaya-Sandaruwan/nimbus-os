/**
 * The Code app's workbench: VS Code (via monaco-vscode-api) in a page of its
 * own, which each Code window shows in an iframe. The page's `path` says
 * which folder or file it opens.
 */
import './workers';
import 'vscode/localExtensionHost';
import '@codingame/monaco-vscode-all-default-extensions';

import { initialize } from '@codingame/monaco-vscode-api';
import {
  createIndexedDBProviders,
  registerFileSystemOverlay,
} from '@codingame/monaco-vscode-files-service-override';
import { initUserKeybindings } from '@codingame/monaco-vscode-keybindings-service-override';
import * as vscode from 'vscode';

import { exposeWorkbench } from './bridge';
import { acceptDroppedPaths } from './drop';
import { DEFAULT_KEYBINDINGS, DEFAULT_SETTINGS } from './defaults';
import { PepolFileSystemProvider } from './fs/provider';
import { getHost } from './host';
import { registerLanguageServers } from './languages/extension';
import { registerRunButton } from './run/extension';
import { registerExtensionRunner } from './run/folder-extension';
import { workbenchServices } from './services';
import { supportShellTasks } from './tasks';
import { installWatermark } from './watermark';
import { reopenWith, resolveTarget, workspacePath } from './workspace';

const OPEN_VSX = 'https://open-vsx.org/vscode';

export async function start(): Promise<void> {
  const container = document.getElementById('workbench');
  if (!container) throw new Error('No #workbench element');
  const host = getHost();
  // Painted until the workbench draws, in the desktop's light or dark.
  document.documentElement.style.background = host.isDark() ? '#1f1f1f' : '#ffffff';

  // The machine's files, in place of the browser-only default.
  registerFileSystemOverlay(1, new PepolFileSystemProvider(host));
  // The user's settings, keybindings, snippets and the like, in IndexedDB.
  await createIndexedDBProviders();
  await initUserKeybindings(JSON.stringify(DEFAULT_KEYBINDINGS, null, 2));

  const target = await resolveTarget(host, new URL(location.href).searchParams.get('path'));

  await initialize(
    workbenchServices(host),
    container,
    {
      workspaceProvider: {
        trusted: true,
        workspace: target.workspace,
        open(workspace, options) {
          const path = workspacePath(workspace);
          if (options?.reuse) reopenWith(path);
          else host.openWindow(path);
          return Promise.resolve(true);
        },
      },
      // Defaults rather than user settings, so updates to them reach everyone.
      configurationDefaults: DEFAULT_SETTINGS,
      defaultLayout: target.file ? { editors: [{ uri: target.file }], force: true } : undefined,
      productConfiguration: {
        nameShort: 'Code',
        // Also an empty window's title, which the Pepol window shows.
        nameLong: 'Code',
        extensionsGallery: {
          serviceUrl: `${OPEN_VSX}/gallery`,
          resourceUrlTemplate: `${OPEN_VSX}/unpkg/{publisher}/{name}/{version}/{path}`,
          extensionUrlTemplate: `${OPEN_VSX}/gallery/{publisher}/{name}/latest`,
          controlUrl: '',
          nlsBaseUrl: '',
        },
      },
    },
    { userHome: vscode.Uri.file(host.who().home) },
  );
  acceptDroppedPaths(host);
  installWatermark();
  await Promise.all([
    exposeWorkbench(),
    registerRunButton(host),
    registerExtensionRunner(host),
    registerLanguageServers(host),
    supportShellTasks(),
  ]);
}
