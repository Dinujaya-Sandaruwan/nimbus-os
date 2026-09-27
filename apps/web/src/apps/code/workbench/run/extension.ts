/**
 * The Run button, a built-in extension: runs the file in the editor in a
 * machine terminal, offering to install its language first if need be.
 */
import { getService, ITerminalService } from '@codingame/monaco-vscode-api';
import { ExtensionHostKind, registerExtension } from '@codingame/monaco-vscode-api/extensions';
import type { ITerminalInstance } from '@codingame/monaco-vscode-api/vscode/vs/workbench/contrib/terminal/browser/terminal';
import type * as vscode from 'vscode';

import type { CodeHost } from '../../host/types';
import { RUNNABLE, runLine, runnerFor, type Runner } from './runners';

const RUN = 'nimbus.runFile';
const TERMINAL = 'Run';

// Runs reuse one terminal while its shell lives.
let terminal: ITerminalInstance | undefined;

const RUNNABLE_FILE = `resourceScheme == file && resourceExtname =~ /^\\.(${RUNNABLE.join('|')})$/i`;

export async function registerRunButton(host: CodeHost): Promise<void> {
  const extension = registerExtension(
    {
      name: 'run',
      publisher: 'nimbus',
      displayName: 'Run',
      version: '1.0.0',
      engines: { vscode: '*' },
      contributes: {
        commands: [{ command: RUN, title: 'Run File', category: 'Run', icon: '$(play)' }],
        menus: {
          'editor/title/run': [{ command: RUN, when: RUNNABLE_FILE, group: 'navigation' }],
          'explorer/context': [{ command: RUN, when: RUNNABLE_FILE, group: 'navigation@90' }],
          commandPalette: [{ command: RUN, when: RUNNABLE_FILE }],
        },
        keybindings: [{ command: RUN, key: 'ctrl+alt+n', when: RUNNABLE_FILE }],
      },
    },
    ExtensionHostKind.LocalProcess,
    { system: true },
  );
  const api = await extension.getApi();
  api.commands.registerCommand(RUN, (uri?: vscode.Uri) => run(api, host, uri));
}

async function run(api: typeof vscode, host: CodeHost, uri?: vscode.Uri): Promise<void> {
  const target = uri ?? api.window.activeTextEditor?.document.uri;
  if (!target) return;
  if (target.scheme !== 'file') {
    void api.window.showWarningMessage('Save the file in the machine to run it.');
    return;
  }
  const runner = runnerFor(target.path);
  if (!runner) {
    void api.window.showWarningMessage(`Code doesn't know how to run ${target.path}.`);
    return;
  }
  const open = api.workspace.textDocuments.find((doc) => doc.uri.toString() === target.toString());
  if (open?.isDirty && !(await open.save())) return;

  const install = await missing(host, runner);
  if (install.length > 0) {
    const choice = await api.window.showInformationMessage(
      `${runner.name} isn't installed in the machine. Install ${install.join(', ')} to run the file?`,
      'Install and Run',
    );
    if (!choice) return;
  }

  // Through the workbench: extensions can only make terminals with a remote.
  const terminals = await getService(ITerminalService);
  if (!terminal || terminal.isDisposed || terminal.exitCode !== undefined) {
    terminal = await terminals.createTerminal({ config: { name: TERMINAL, icon: { id: 'play' } } });
    await settled(terminal);
  }
  terminals.setActiveInstance(terminal);
  await terminals.revealTerminal(terminal);
  await terminal.sendText(runLine(runner, target.path, install), true);
}

/**
 * Resolves once a new terminal's shell has printed its greeting and prompt,
 * so the command isn't echoed above them.
 */
function settled(instance: ITerminalInstance): Promise<void> {
  return new Promise((resolve) => {
    let idle: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      clearTimeout(idle);
      clearTimeout(limit);
      listener.dispose();
      resolve();
    };
    const limit = setTimeout(done, 3000);
    const listener = instance.onData(() => {
      clearTimeout(idle);
      idle = setTimeout(done, 150);
    });
  });
}

/** The packages a runner needs that aren't installed. */
async function missing(host: CodeHost, runner: Runner): Promise<string[]> {
  const needs = Object.entries(runner.needs);
  const found = await Promise.all(needs.map(([, file]) => host.fs.stat(file).catch(() => null)));
  return needs.filter((_, i) => !found[i]).map(([pkg]) => pkg);
}
