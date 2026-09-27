/**
 * The Code app's workbench: VS Code (via monaco-vscode-api) in a page of its
 * own, which each Code window shows in an iframe.
 */
import './workers';
import 'vscode/localExtensionHost';
import '@codingame/monaco-vscode-all-default-extensions';

import { initialize } from '@codingame/monaco-vscode-api';
import { initUserConfiguration } from '@codingame/monaco-vscode-configuration-service-override';
import { createIndexedDBProviders } from '@codingame/monaco-vscode-files-service-override';
import { initUserKeybindings } from '@codingame/monaco-vscode-keybindings-service-override';
import * as vscode from 'vscode';

import { DEFAULT_KEYBINDINGS, DEFAULT_SETTINGS } from './defaults';
import { workbenchServices } from './services';

const OPEN_VSX = 'https://open-vsx.org/vscode';

async function start() {
  const container = document.getElementById('workbench');
  if (!container) throw new Error('No #workbench element');

  // Settings, keybindings, snippets and the like, kept in IndexedDB.
  await createIndexedDBProviders();
  await Promise.all([
    initUserConfiguration(JSON.stringify(DEFAULT_SETTINGS, null, 2)),
    initUserKeybindings(JSON.stringify(DEFAULT_KEYBINDINGS, null, 2)),
  ]);

  await initialize(
    workbenchServices(),
    container,
    {
      workspaceProvider: {
        trusted: true,
        workspace: undefined,
        open: () => Promise.resolve(false),
      },
      productConfiguration: {
        nameShort: 'Code',
        nameLong: 'Nimbus Code',
        extensionsGallery: {
          serviceUrl: `${OPEN_VSX}/gallery`,
          resourceUrlTemplate: `${OPEN_VSX}/unpkg/{publisher}/{name}/{version}/{path}`,
          extensionUrlTemplate: `${OPEN_VSX}/gallery/{publisher}/{name}/latest`,
          controlUrl: '',
          nlsBaseUrl: '',
        },
      },
    },
    // Otherwise the first folder opened would count as the home folder.
    { userHome: vscode.Uri.file('/') },
  );
}

void start();
