/**
 * Runs the folder open in Code as a VS Code extension, the way F5 does in the
 * desktop app: its commands, views and snippets appear in this window straight
 * away. Run it again after a change to pick the change up.
 */
import { getService, IExtensionService } from '@codingame/monaco-vscode-api';
import {
  ExtensionHostKind,
  registerExtension,
  type RegisterLocalExtensionResult,
} from '@codingame/monaco-vscode-api/extensions';
import { ExtensionIdentifier } from '@codingame/monaco-vscode-api/vscode/vs/platform/extensions/common/extensions';
import type * as vscode from 'vscode';

import type { CodeHost, CodeHostFs } from '../../host/types';
import { isCarried, readManifest } from './folder-manifest';

const RUN = 'nimbus.runFolderExtension';
const ON_MANIFEST = 'resourceFilename == package.json';

/** What's running now, to take away before the next run. */
let running: RegisterLocalExtensionResult | undefined;

export async function registerExtensionRunner(host: CodeHost): Promise<void> {
  const extension = registerExtension(
    {
      name: 'run-folder-extension',
      publisher: 'nimbus',
      displayName: 'Run Folder as Extension',
      version: '1.0.0',
      engines: { vscode: '*' },
      contributes: {
        commands: [
          {
            command: RUN,
            title: 'Run This Folder as an Extension',
            category: 'Developer',
            icon: '$(debug-alt)',
          },
        ],
        menus: {
          'editor/title/run': [{ command: RUN, when: ON_MANIFEST, group: 'navigation' }],
          'explorer/context': [{ command: RUN, when: ON_MANIFEST, group: 'navigation@91' }],
        },
      },
    },
    ExtensionHostKind.LocalProcess,
    { system: true },
  );
  const api = await extension.getApi();
  api.commands.registerCommand(RUN, () =>
    api.window.withProgress(
      {
        location: api.ProgressLocation.Notification,
        title: 'Starting the extension in this folder…',
      },
      () => run(api, host.fs),
    ),
  );
}

async function run(api: typeof vscode, fs: CodeHostFs): Promise<void> {
  const folder = api.workspace.workspaceFolders?.[0]?.uri;
  if (folder?.scheme !== 'file') {
    void api.window.showWarningMessage('Open an extension folder first.');
    return;
  }
  try {
    const text = new TextDecoder().decode(await fs.read(`${folder.path}/package.json`));
    const manifest = readManifest(text);
    if ('problem' in manifest) {
      void api.window.showWarningMessage(manifest.problem);
      return;
    }

    await running?.dispose();
    running = undefined;

    // Read everything before registering: an extension can activate the moment
    // it's registered, and a file that isn't there yet fails it for good.
    const files: { path: string; url: string }[] = [];
    for await (const { path, data } of walk(fs, folder.path)) {
      files.push({ path, url: await dataUrl(data) });
    }
    const extension = registerExtension(manifest.manifest, ExtensionHostKind.LocalWebWorker);
    running = extension;
    for (const { path, url } of files) extension.registerFileUrl(path, url);
    await extension.whenReady();
    if (await started(extension.id, manifest.hasCode)) {
      void api.window.showInformationMessage(`${manifest.title} is running in this window.`);
    } else {
      void api.window.showErrorMessage(
        `${manifest.title} didn't start. Its "browser" entry may be missing or failing: check that it's built.`,
      );
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    void api.window.showErrorMessage(`Couldn't run this extension: ${reason}`);
  }
}

/**
 * Starts the extension now rather than on its first activation event, so a
 * failure shows at once. Activating doesn't reject when the code fails to load:
 * only a successful start records its timings.
 */
async function started(id: string, hasCode: boolean): Promise<boolean> {
  if (!hasCode) return true;
  const service = await getService(IExtensionService);
  const identifier = new ExtensionIdentifier(id);
  await service.activateById(identifier, {
    startup: false,
    extensionId: identifier,
    activationEvent: RUN,
  });
  return Boolean(service.getExtensionsStatus()[id]?.activationTimes);
}

/** Not a blob URL: the extension host's worker has its own origin and can't fetch those. */
function dataUrl(data: Uint8Array): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result as string);
    };
    reader.onerror = () => {
      reject(new Error('Could not read a file of the extension'));
    };
    reader.readAsDataURL(new Blob([data as BlobPart]));
  });
}

/** Every file an extension could read, with its path relative to the folder. */
async function* walk(
  fs: CodeHostFs,
  root: string,
  relative = '',
): AsyncGenerator<{ path: string; data: Uint8Array }> {
  for (const entry of await fs.list(`${root}/${relative}`)) {
    if (!isCarried(entry.name)) continue;
    const path = `${relative}${entry.name}`;
    if (entry.type === 'directory') yield* walk(fs, root, `${path}/`);
    else if (entry.type === 'file') yield { path, data: await fs.read(`${root}/${path}`) };
  }
}
